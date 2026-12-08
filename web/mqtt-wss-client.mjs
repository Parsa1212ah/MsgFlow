import { EventEmitter } from 'node:events';

const MQTT_PROTOCOL = Buffer.from('MQTT', 'utf8');

function mqttString(value) {
  const data = Buffer.from(value, 'utf8');
  if (data.length > 0xffff) throw new Error('MQTT_STRING_TOO_LONG');
  const length = Buffer.alloc(2);
  length.writeUInt16BE(data.length);
  return Buffer.concat([length, data]);
}

function remainingLength(value) {
  if (!Number.isInteger(value) || value < 0 || value > 268435455) {
    throw new Error('MQTT_PACKET_TOO_LARGE');
  }
  const encoded = [];
  do {
    let digit = value % 128;
    value = Math.floor(value / 128);
    if (value > 0) digit |= 0x80;
    encoded.push(digit);
  } while (value > 0);
  return Buffer.from(encoded);
}

function mqttPacket(header, body) {
  return Buffer.concat([Buffer.from([header]), remainingLength(body.length), body]);
}

function decodeRemainingLength(buffer) {
  let multiplier = 1;
  let value = 0;
  let offset = 1;
  for (let count = 0; count < 4; count++) {
    if (offset >= buffer.length) return null;
    const digit = buffer[offset++];
    value += (digit & 0x7f) * multiplier;
    if ((digit & 0x80) === 0) return { value, offset };
    multiplier *= 128;
  }
  throw new Error('MQTT_MALFORMED_REMAINING_LENGTH');
}

function uint16(value) {
  const result = Buffer.alloc(2);
  result.writeUInt16BE(value);
  return result;
}

function waitFor(promise, timeoutMs, code) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(code)), timeoutMs);
    }),
  ]).finally(() => clearTimeout(timer));
}

/** Small MQTT 3.1.1 subset for the test panels and same-host broker link. */
export class MqttWssClient extends EventEmitter {
  constructor({ uri, username, password, clientId, timeoutMs = 10000 }) {
    super();
    const endpoint = new URL(uri);
    // Public clients use WSS/443. The server admin service may use unencrypted
    // WS only to the broker's listener bound to this same host's loopback.
    const publicWss = endpoint.protocol === 'wss:' &&
      (endpoint.port === '' || endpoint.port === '443');
    const sameHostWs = endpoint.protocol === 'ws:' &&
      endpoint.hostname === '127.0.0.1' && endpoint.port === '9001';
    if ((!publicWss && !sameHostWs) || endpoint.pathname !== '/mqtt' ||
        endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
      throw new Error('MQTT_WSS_ENDPOINT_INVALID');
    }
    this.uri = endpoint.href;
    this.username = username;
    this.password = password;
    this.clientId = clientId;
    this.timeoutMs = timeoutMs;
    this.socket = null;
    this.buffer = Buffer.alloc(0);
    this.packetId = 0;
    this.pendingPublish = new Map();
    this.pendingSubscribe = new Map();
    this.connected = false;
    this.pingTimer = null;
  }

  nextPacketId() {
    this.packetId = this.packetId >= 0xffff ? 1 : this.packetId + 1;
    return this.packetId;
  }

  send(body) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      throw new Error('MQTT_SOCKET_NOT_OPEN');
    }
    this.socket.send(body);
  }

  connect() {
    if (this.socket) return Promise.reject(new Error('MQTT_ALREADY_STARTED'));
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) reject(error);
        else resolve();
      };
      const timer = setTimeout(() => finish(new Error('MQTT_CONNACK_TIMEOUT')), this.timeoutMs);
      try {
        this.socket = new WebSocket(this.uri, ['mqtt']);
        this.socket.binaryType = 'arraybuffer';
      } catch (error) {
        const detail = error && typeof error === 'object'
          ? [error.name, error.code].filter((part) => typeof part === 'string').join('_')
          : 'UNKNOWN';
        const safeDetail = detail.replace(/[^A-Z0-9_]/gi, '').slice(0, 40) || 'UNKNOWN';
        finish(new Error(`MQTT_WSS_OPEN_FAILED_${safeDetail}`));
        return;
      }
      this.socket.addEventListener('open', () => {
        try {
          const flags = 0x02 | (this.username ? 0x80 : 0) | (this.password ? 0x40 : 0);
          const connectBody = [
            mqttString(MQTT_PROTOCOL.toString('utf8')),
            Buffer.from([4, flags]),
            uint16(60),
            mqttString(this.clientId),
          ];
          if (this.username) connectBody.push(mqttString(this.username));
          if (this.password) connectBody.push(mqttString(this.password));
          this.send(mqttPacket(0x10, Buffer.concat(connectBody)));
        } catch {
          finish(new Error('MQTT_CONNECT_SEND_FAILED'));
        }
      });
      this.socket.addEventListener('message', (event) => {
        try {
          const data = event.data instanceof ArrayBuffer
            ? Buffer.from(event.data)
            : Buffer.from(event.data);
          this.buffer = Buffer.concat([this.buffer, data]);
          this.processPackets(finish);
        } catch {
          finish(new Error('MQTT_PACKET_PARSE_FAILED'));
          this.emit('error', new Error('MQTT_PACKET_PARSE_FAILED'));
        }
      });
      this.socket.addEventListener('error', () => finish(new Error('MQTT_WSS_ERROR')));
      this.socket.addEventListener('close', () => {
        this.connected = false;
        clearInterval(this.pingTimer);
        for (const pending of this.pendingPublish.values()) pending.reject(new Error('MQTT_DISCONNECTED'));
        for (const pending of this.pendingSubscribe.values()) pending.reject(new Error('MQTT_DISCONNECTED'));
        this.pendingPublish.clear();
        this.pendingSubscribe.clear();
        this.emit('close');
      });
    });
  }

  processPackets(connectFinish = () => {}) {
    while (this.buffer.length >= 2) {
      const remaining = decodeRemainingLength(this.buffer);
      if (!remaining) return;
      if (remaining.value > 2048) throw new Error('MQTT_INBOUND_PACKET_TOO_LARGE');
      const packetLength = remaining.offset + remaining.value;
      if (this.buffer.length < packetLength) return;
      const header = this.buffer[0];
      const body = this.buffer.subarray(remaining.offset, packetLength);
      this.buffer = this.buffer.subarray(packetLength);
      this.handlePacket(header, body, connectFinish);
    }
  }

  handlePacket(header, body, connectFinish) {
    const type = header >> 4;
    if (type === 2) {
      if (body.length !== 2 || body[1] !== 0) {
        connectFinish(new Error(`MQTT_CONNECT_REFUSED_${body[1] ?? 'MALFORMED'}`));
        return;
      }
      this.connected = true;
      connectFinish();
      this.emit('connect');
      this.pingTimer = setInterval(() => {
        try { this.send(mqttPacket(0xc0, Buffer.alloc(0))); } catch { /* close event reports loss */ }
      }, 25000);
    } else if (type === 9) {
      if (body.length < 3) throw new Error('MQTT_SUBACK_MALFORMED');
      const id = body.readUInt16BE(0);
      const pending = this.pendingSubscribe.get(id);
      if (pending) {
        this.pendingSubscribe.delete(id);
        if (body[2] === 0x80) pending.reject(new Error('MQTT_SUBSCRIBE_REJECTED'));
        else pending.resolve();
      }
    } else if (type === 4) {
      if (body.length !== 2) throw new Error('MQTT_PUBACK_MALFORMED');
      const id = body.readUInt16BE(0);
      const pending = this.pendingPublish.get(id);
      if (pending) {
        this.pendingPublish.delete(id);
        pending.resolve();
      }
    } else if (type === 3) {
      this.handlePublish(header, body);
    } else if (type === 13) {
      if (body.length !== 0) throw new Error('MQTT_PINGRESP_MALFORMED');
    } else if (type === 14) {
      this.socket?.close();
    }
  }

  handlePublish(header, body) {
    if (body.length < 2) throw new Error('MQTT_PUBLISH_MALFORMED');
    const topicLength = body.readUInt16BE(0);
    if (body.length < 2 + topicLength) throw new Error('MQTT_TOPIC_MALFORMED');
    const topic = body.toString('utf8', 2, 2 + topicLength);
    let offset = 2 + topicLength;
    const qos = (header >> 1) & 0x03;
    let packetId = 0;
    if (qos === 1 || qos === 2) {
      if (body.length < offset + 2) throw new Error('MQTT_PUBLISH_PACKET_ID_MISSING');
      packetId = body.readUInt16BE(offset);
      offset += 2;
    }
    const payload = body.subarray(offset);
    if (qos === 1) this.send(mqttPacket(0x40, uint16(packetId)));
    else if (qos === 2) throw new Error('MQTT_QOS2_UNSUPPORTED');
    this.emit('message', topic, payload);
  }

  subscribe(topic) {
    const id = this.nextPacketId();
    const body = Buffer.concat([uint16(id), mqttString(topic), Buffer.from([1])]);
    const result = new Promise((resolve, reject) => {
      this.pendingSubscribe.set(id, { resolve, reject });
    });
    try { this.send(mqttPacket(0x82, body)); }
    catch (error) { this.pendingSubscribe.delete(id); throw error; }
    return waitFor(result, this.timeoutMs, 'MQTT_SUBACK_TIMEOUT');
  }

  publishQos1(topic, payload) {
    const id = this.nextPacketId();
    const body = Buffer.concat([mqttString(topic), uint16(id), Buffer.from(payload)]);
    const result = new Promise((resolve, reject) => {
      this.pendingPublish.set(id, { resolve, reject });
    });
    try { this.send(mqttPacket(0x32, body)); }
    catch (error) { this.pendingPublish.delete(id); throw error; }
    return waitFor(result, this.timeoutMs, 'MQTT_PUBACK_TIMEOUT');
  }

  close() {
    clearInterval(this.pingTimer);
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      try { this.send(mqttPacket(0xe0, Buffer.alloc(0))); } catch { /* already closing */ }
      this.socket.close();
    }
  }
}
