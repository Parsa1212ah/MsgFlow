import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { MqttWssClient } from './mqtt-wss-client.mjs';

const COMMAND_TOPIC_PREFIX = 'smsrelay/v1/devices/';
const RESULT_SUBSCRIPTIONS = [
  'smsrelay/v1/devices/+/events/message',
  'smsrelay/v1/devices/+/events/device',
];
const DEVICE_UID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SMS_STATUS = new Set(['MODEM_ACCEPTED', 'MODEM_REJECTED', 'OUTCOME_UNKNOWN', 'NOT_SUBMITTED']);
const MAX_EVENT_BYTES = 2048;
const CLAIM_BATCH_SIZE = 1;
const LEASE_MS = 30_000;
const DEVICE_ONLINE_WINDOW_SECONDS = 90;

function safeErrorCode(error) {
  const raw = error && typeof error === 'object' ? (error.code || error.name) : 'UNKNOWN';
  return String(raw || 'UNKNOWN').replace(/[^A-Z0-9_-]/gi, '').slice(0, 48) || 'UNKNOWN';
}

export function buildSmsCommand(row) {
  if (!row || !UUID_RE.test(String(row.message_id || '')) ||
      !DEVICE_UID_RE.test(String(row.device_uid || '')) ||
      !/^\+[1-9][0-9]{7,14}$/.test(String(row.recipient_e164 || '')) ||
      typeof row.body !== 'string' || Buffer.byteLength(row.body, 'utf8') > 512 ||
      !row.body || row.body.includes('\0') ||
      Array.from(row.body).some((char) => char.codePointAt(0) > 0xffff)) {
    throw new Error('SMS_COMMAND_INVALID');
  }
  const expiresAt = Math.floor(new Date(row.expires_at).getTime() / 1000);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) {
    throw new Error('SMS_COMMAND_EXPIRED');
  }
  return {
    topic: `${COMMAND_TOPIC_PREFIX}${row.device_uid}/commands`,
    commandId: row.message_id,
    payload: {
      version: 1,
      command_id: row.message_id,
      type: 'sms.send',
      to: row.recipient_e164,
      text: row.body,
      expires_at: expiresAt,
    },
  };
}

export function buildDevicePingCommand(row) {
  const command = row?.payload;
  const expiresAt = Math.floor(Number(command?.expires_at));
  if (!row || row.aggregate_type !== 'device' || row.event_type !== 'device.ping' ||
      !DEVICE_UID_RE.test(String(row.device_uid || '')) ||
      !UUID_RE.test(String(command?.command_id || '')) || command?.type !== 'device.ping' ||
      command?.version !== 1 || !Number.isSafeInteger(expiresAt) ||
      expiresAt <= Math.floor(Date.now() / 1000)) {
    throw new Error('DEVICE_PING_INVALID');
  }
  return {
    topic: `${COMMAND_TOPIC_PREFIX}${row.device_uid}/commands`,
    commandId: command.command_id,
    payload: { version: 1, command_id: command.command_id, type: 'device.ping', expires_at: expiresAt },
  };
}

export function parseDeviceMessageEvent(topic, bytes) {
  if (typeof topic !== 'string') return null;
  const match = /^smsrelay\/v1\/devices\/([^/+]+)\/events\/(message|device)$/.exec(topic);
  if (!match || !DEVICE_UID_RE.test(match[1])) return null;
  const payload = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes || []);
  if (payload.length === 0 || payload.length > MAX_EVENT_BYTES) return null;
  let event;
  try { event = JSON.parse(payload.toString('utf8')); } catch { return null; }
  const isPing = match[2] === 'device';
  if (!event || typeof event !== 'object' || Array.isArray(event) || event.version !== 1 ||
      !UUID_RE.test(String(event.event_id || ''))) return null;
  if (isPing && event.type === 'device.online') {
    if (Object.keys(event).sort().join(',') !== 'event_id,type,version') return null;
    return {
      kind: 'device.status', deviceUid: match[1], eventId: event.event_id,
      commandId: null, status: 'ONLINE', payload: { version: 1, type: 'device.online', event_id: event.event_id },
    };
  }
  if (!UUID_RE.test(String(event.command_id || ''))) return null;
  if (isPing) {
    if (event.type !== 'device.ping.result' || event.status !== 'PONG' ||
        Object.keys(event).sort().join(',') !== 'command_id,event_id,status,type,version') return null;
  } else if (event.type !== 'sms.result' || !SMS_STATUS.has(event.status) ||
      event.receipt_verified !== false || (event.error_code !== undefined &&
        (typeof event.error_code !== 'string' || !/^[A-Z0-9_-]{1,48}$/.test(event.error_code))) ||
      !['command_id,event_id,receipt_verified,status,type,version', 'command_id,error_code,event_id,receipt_verified,status,type,version'].includes(Object.keys(event).sort().join(','))) return null;
  return {
    kind: isPing ? 'device.ping' : 'sms',
    deviceUid: match[1],
    eventId: event.event_id,
    commandId: event.command_id,
    status: event.status,
    errorCode: event.error_code || null,
    payload: {
      version: 1,
      type: isPing ? 'device.ping.result' : 'sms.result',
      event_id: event.event_id,
      command_id: event.command_id,
      status: event.status,
      ...(!isPing ? { receipt_verified: false } : {}),
      ...(event.error_code ? { error_code: event.error_code } : {}),
    },
  };
}

export class CustomerMqttRepository {
  constructor(pool, { leaseMs = LEASE_MS, onlineWindowSeconds = DEVICE_ONLINE_WINDOW_SECONDS } = {}) {
    this.pool = pool;
    this.leaseMs = leaseMs;
    this.onlineWindowSeconds = onlineWindowSeconds;
  }

  async claimBatch(limit = CLAIM_BATCH_SIZE) {
    const client = await this.pool.connect();
    const leaseToken = randomUUID();
    try {
      await client.query('BEGIN');
      await client.query(`
        UPDATE app.devices
        SET status='offline',updated_at=now()
        WHERE organization_id IS NOT NULL AND revoked_at IS NULL AND status='online'
          AND (last_seen_at IS NULL OR last_seen_at <= now() - ($1::int * interval '1 second'))
      `, [this.onlineWindowSeconds]);
      await client.query(`
        UPDATE app.messages AS m
        SET status='failed', error_code='COMMAND_EXPIRED', completed_at=now(), updated_at=now()
        WHERE status='queued' AND expires_at <= now()
          AND NOT EXISTS (
            SELECT 1 FROM app.outbox_events e
            WHERE e.aggregate_type='message' AND e.aggregate_id=m.id AND e.status='publishing'
          )
      `);
      await client.query(`
        UPDATE app.messages
        SET status='unknown', error_code='COMMAND_EXPIRED_AFTER_DISPATCH', completed_at=now(), updated_at=now()
        WHERE status='dispatched' AND expires_at <= now()
      `);
      await client.query(`
        UPDATE app.outbox_events e
        SET status='dead_letter', last_error='COMMAND_EXPIRED', lease_token=NULL, lease_until=NULL
        WHERE e.status='pending' AND e.aggregate_type='message'
          AND EXISTS (SELECT 1 FROM app.messages m WHERE m.id=e.aggregate_id AND m.status='failed' AND m.error_code='COMMAND_EXPIRED')
      `);
      await client.query(`
        UPDATE app.outbox_events
        SET status='dead_letter',last_error='COMMAND_EXPIRED',lease_token=NULL,lease_until=NULL
        WHERE status='pending' AND event_type='device.ping'
          AND payload->>'expires_at' ~ '^[0-9]+$'
          AND (payload->>'expires_at')::bigint <= extract(epoch from now())::bigint
      `);
      const stalePublish = await client.query(`
        UPDATE app.outbox_events
        SET status='dead_letter',last_error='BROKER_ACK_UNKNOWN',lease_token=NULL,lease_until=NULL
        WHERE status='publishing' AND lease_until <= now()
        RETURNING aggregate_type,aggregate_id
      `);
      if (stalePublish.rows.length) {
        const uncertainMessages = stalePublish.rows
          .filter((row) => row.aggregate_type === 'message')
          .map((row) => row.aggregate_id);
        if (uncertainMessages.length) {
        await client.query(`
          UPDATE app.messages
          SET status='unknown',error_code='BROKER_ACK_UNKNOWN',error_detail=NULL,completed_at=now(),updated_at=now()
          WHERE id=ANY($1::uuid[]) AND status='queued'
        `, [uncertainMessages]);
        }
      }
      const { rows } = await client.query(`
        SELECT e.id AS event_id,e.organization_id,e.aggregate_id,e.aggregate_type,e.event_type,e.payload,
               m.id AS message_id,m.recipient_e164,m.body,m.expires_at,d.device_uid
        FROM app.outbox_events e
        LEFT JOIN app.messages m ON e.aggregate_type='message' AND m.id=e.aggregate_id AND m.organization_id=e.organization_id
        JOIN app.devices d ON (d.organization_id=e.organization_id OR EXISTS (
          SELECT 1 FROM app.device_shares s WHERE s.device_id=d.id AND s.organization_id=e.organization_id AND s.revoked_at IS NULL)) AND (
          (e.aggregate_type='message' AND d.id=m.device_id) OR
          (e.aggregate_type='device' AND d.id=e.aggregate_id)
        )
        WHERE e.status='pending' AND e.event_type IN ('message.created','device.ping')
          AND e.available_at <= now()
          AND (e.lease_until IS NULL OR e.lease_until < now())
          AND ((e.event_type='message.created' AND m.status='queued' AND m.expires_at > now()) OR
               (e.event_type='device.ping' AND e.payload->>'expires_at' ~ '^[0-9]+$' AND
                (e.payload->>'expires_at')::bigint > extract(epoch from now())::bigint))
          AND d.status='online' AND d.last_seen_at > now() - ($2::int * interval '1 second')
          AND (e.aggregate_type <> 'message' OR NOT EXISTS (
            SELECT 1
            FROM app.messages active_message
            LEFT JOIN app.outbox_events active_event
              ON active_event.aggregate_type='message' AND active_event.aggregate_id=active_message.id
            WHERE active_message.device_id=m.device_id AND active_message.id<>m.id
              AND active_message.expires_at > now()
              AND (active_message.status IN ('dispatched','unknown') OR active_event.status='publishing')
          ))
        ORDER BY e.available_at, e.created_at
        LIMIT $1 FOR UPDATE OF e SKIP LOCKED
      `, [limit, this.onlineWindowSeconds]);
      const leased = [];
      for (const row of rows) {
        let command;
        try { command = row.event_type === 'message.created' ? buildSmsCommand(row) : buildDevicePingCommand(row); }
        catch (error) {
          const code = error?.message?.includes('EXPIRED') ? 'COMMAND_EXPIRED' : 'COMMAND_INVALID';
          if (row.aggregate_type === 'message') {
            await client.query(`
              UPDATE app.messages SET status='failed',error_code=$2,completed_at=now(),updated_at=now()
              WHERE id=$1 AND status='queued'
            `, [row.message_id, code]);
          }
          await client.query(`
            UPDATE app.outbox_events SET status='dead_letter',last_error=$2,lease_token=NULL,lease_until=NULL
            WHERE id=$1 AND status='pending'
          `, [row.event_id, code]);
          continue;
        }
        const updated = await client.query(`
          UPDATE app.outbox_events
          SET status='publishing',lease_token=$2,lease_until=now()+($3::int * interval '1 millisecond'),attempts=attempts+1
          WHERE id=$1 AND status='pending'
          RETURNING attempts
        `, [row.event_id, leaseToken, this.leaseMs]);
        if (updated.rowCount === 1) leased.push({ ...command, eventId: row.event_id, leaseToken, attempts: updated.rows[0].attempts });
      }
      await client.query('COMMIT');
      return leased;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally { client.release(); }
  }

  async markPublished(item) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(`
        UPDATE app.outbox_events
        SET status='published', published_at=now(), last_error=NULL, lease_token=NULL, lease_until=NULL
        WHERE id=$1 AND lease_token=$2 AND status='publishing'
        RETURNING organization_id, aggregate_id, aggregate_type
      `, [item.eventId, item.leaseToken]);
      if (rows[0]?.aggregate_type === 'message') {
        await client.query(`
          UPDATE app.messages SET status='dispatched', updated_at=now()
          WHERE id=$1 AND organization_id=$2 AND status='queued'
        `, [rows[0].aggregate_id, rows[0].organization_id]);
      }
      await client.query('COMMIT');
      return rows.length === 1;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally { client.release(); }
  }

  async markPublishUnknown(item, errorCode) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(`
        UPDATE app.outbox_events
        SET status='dead_letter', last_error='BROKER_ACK_UNKNOWN', lease_token=NULL, lease_until=NULL
        WHERE id=$1 AND lease_token=$2 AND status='publishing'
        RETURNING organization_id, aggregate_id, aggregate_type
      `, [item.eventId, item.leaseToken]);
      if (rows[0]?.aggregate_type === 'message') {
        await client.query(`
          UPDATE app.messages
          SET status='unknown', error_code='BROKER_ACK_UNKNOWN', error_detail=NULL,
              completed_at=now(), updated_at=now()
          WHERE id=$1 AND organization_id=$2 AND status='queued'
        `, [rows[0].aggregate_id, rows[0].organization_id]);
      }
      await client.query('COMMIT');
      return rows.length === 1;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally { client.release(); }
  }

  async recordDeviceEvent(event) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const deviceResult = await client.query(`
        SELECT id, organization_id FROM app.devices
        WHERE device_uid=$1 AND organization_id IS NOT NULL AND revoked_at IS NULL
          AND status IN ('claim_pending','online','offline')
        FOR UPDATE
      `, [event.deviceUid]);
      const device = deviceResult.rows[0];
      if (!device) { await client.query('ROLLBACK'); return { accepted: false, reason: 'DEVICE_UNKNOWN' }; }
      if (event.kind === 'device.ping') {
        const command = (await client.query(`
          SELECT id FROM app.outbox_events
          WHERE aggregate_type='device' AND aggregate_id=$1 AND event_type='device.ping'
            AND status IN ('publishing','published') AND payload->>'command_id'=$2
        `, [device.id, event.commandId])).rows[0];
        if (!command) { await client.query('ROLLBACK'); return { accepted: false, reason: 'COMMAND_UNKNOWN' }; }
      } else if (event.kind === 'sms') {
        const message = (await client.query(`
          SELECT id,status FROM app.messages
          WHERE id=$1 AND device_id=$2
        `, [event.commandId, device.id])).rows[0];
        if (!message) { await client.query('ROLLBACK'); return { accepted: false, reason: 'COMMAND_UNKNOWN' }; }
      }
      const inserted = await client.query(`
        INSERT INTO app.device_events(device_id,event_id,event_type,payload)
        VALUES($1,$2,$3,$4)
        ON CONFLICT (device_id,event_id) DO NOTHING
        RETURNING id
      `, [device.id, event.eventId,
        event.kind === 'device.ping' ? 'device.ping.result' :
          (event.kind === 'device.status' ? 'device.online' : 'sms.result'), event.payload]);
      if (inserted.rowCount === 0) {
        const previous = (await client.query(`
          SELECT payload FROM app.device_events WHERE device_id=$1 AND event_id=$2
        `, [device.id, event.eventId])).rows[0]?.payload;
        const sameResult = previous?.event_id === event.eventId && previous?.type === event.payload.type &&
          (event.kind === 'device.status' || previous?.command_id === event.commandId) &&
          (event.kind === 'device.status' || previous?.status === event.status) &&
          (event.kind === 'device.status' || previous?.receipt_verified === event.payload.receipt_verified) &&
          (event.kind === 'device.status' || (previous?.error_code || null) === event.errorCode);
        if (!sameResult) { await client.query('ROLLBACK'); return { accepted: false, reason: 'EVENT_ID_CONFLICT' }; }
        await client.query('COMMIT');
        return { accepted: true, duplicate: true };
      }
      await client.query(`
        UPDATE app.devices SET last_seen_at=now(),updated_at=now(),status='online'
        WHERE id=$1 AND status IN ('online','offline','claim_pending')
      `, [device.id]);
      if (event.kind === 'device.ping') {
        await client.query('COMMIT');
        return { accepted: true, duplicate: false };
      }
      if (event.kind === 'device.status') {
        await client.query('COMMIT');
        return { accepted: true, duplicate: false };
      }
      const status = {
        MODEM_ACCEPTED: 'accepted',
        MODEM_REJECTED: 'failed',
        OUTCOME_UNKNOWN: 'unknown',
        NOT_SUBMITTED: 'failed',
      }[event.status];
      const errorCode = event.errorCode || (event.status === 'MODEM_REJECTED' ? 'MODEM_REJECTED' :
        event.status === 'NOT_SUBMITTED' ? 'NOT_SUBMITTED' :
          event.status === 'OUTCOME_UNKNOWN' ? 'MODEM_OUTCOME_UNKNOWN' : null);
      await client.query(`
        UPDATE app.messages
        SET status=$2, error_code=$3, error_detail=NULL,
            submitted_at=CASE WHEN $2='accepted' THEN now() ELSE submitted_at END,
            completed_at=now(), updated_at=now()
        WHERE id=$1 AND (
          status IN ('queued','dispatched') OR
          (status='unknown' AND error_code IN
            ('COMMAND_EXPIRED_AFTER_DISPATCH','BROKER_ACK_UNKNOWN'))
        )
      `, [event.commandId, status, errorCode]);
      await client.query('COMMIT');
      return { accepted: true, duplicate: false };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally { client.release(); }
  }
}

export class CustomerMqttWorker {
  constructor({ repository, mqtt, logger = console, enableResultAcks = false }) {
    this.repository = repository;
    this.mqtt = mqtt;
    this.logger = logger;
    this.enableResultAcks = enableResultAcks;
  }

  async dispatchBatch() {
    const pending = await this.repository.claimBatch();
    let published = 0;
    for (const item of pending) {
      try {
        await this.mqtt.publishQos1(item.topic, JSON.stringify(item.payload));
        const recorded = await this.repository.markPublished(item);
        if (recorded) {
          published += 1;
          this.logger.info('customer_mqtt command=broker_accepted qos=1 payload=redacted');
        } else {
          this.logger.error('customer_mqtt command=broker_accepted database_state=unconfirmed automatic_republish=false');
        }
      } catch (error) {
        await this.repository.markPublishUnknown(item, safeErrorCode(error));
        this.logger.error(`customer_mqtt command=outcome_unknown error=${safeErrorCode(error)} automatic_republish=false`);
      }
    }
    return { claimed: pending.length, published };
  }

  async handleMessage(topic, payload) {
    const event = parseDeviceMessageEvent(topic, payload);
    if (!event) {
      this.logger.warn('customer_mqtt device_event=rejected reason=SCHEMA_OR_TOPIC');
      return { accepted: false };
    }
    const result = await this.repository.recordDeviceEvent(event);
    if (result.accepted) this.logger.info(`customer_mqtt device_event=recorded status=${event.status} duplicate=${Boolean(result.duplicate)}`);
    else this.logger.warn(`customer_mqtt device_event=rejected reason=${result.reason}`);
    if (result.accepted && event.kind === 'sms' && this.enableResultAcks) {
      const ackTopic = `smsrelay/v1/devices/${event.deviceUid}/commands`;
      const ack = JSON.stringify({
        version: 1,
        type: 'sms.result.ack',
        command_id: event.commandId,
        event_id: event.eventId,
      });
      try {
        await this.mqtt.publishQos1(ackTopic, ack);
        this.logger.info('customer_mqtt result_ack=broker_accepted database_committed=true');
      } catch (error) {
        // The device must keep the same result event and ask again later.
        this.logger.error(`customer_mqtt result_ack=unconfirmed error=${safeErrorCode(error)}`);
      }
    }
    return result;
  }
}

function required(name) {
  const value = process.env[name];
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${name}_REQUIRED`);
  return value.trim();
}

async function sleep(ms) { await new Promise((resolve) => setTimeout(resolve, ms)); }

async function run() {
  const pool = new Pool({
    host: process.env.SMSRELAY_DB_HOST || '127.0.0.1',
    port: Number(process.env.SMSRELAY_DB_PORT || 5432),
    database: process.env.SMSRELAY_DB_NAME || 'smsrelay',
    user: process.env.SMSRELAY_DB_USER || 'smsrelay_worker_login',
    password: required('SMSRELAY_DB_PASSWORD'),
    max: 4,
    connectionTimeoutMillis: 5000,
    ssl: process.env.SMSRELAY_DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
  });
  const mqttConfig = {
    uri: required('SMSRELAY_MQTT_URI'),
    username: required('SMSRELAY_MQTT_USERNAME'),
    password: required('SMSRELAY_MQTT_PASSWORD'),
    clientId: `smsrelay-customer-worker-${randomUUID()}`,
  };
  const repository = new CustomerMqttRepository(pool);
  let running = true;
  let currentClient = null;
  const stop = () => { running = false; currentClient?.close(); };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  await pool.query('SELECT 1');
  console.log('customer_mqtt worker=starting secrets=redacted');

  while (running) {
    const mqtt = new MqttWssClient(mqttConfig);
    currentClient = mqtt;
    const worker = new CustomerMqttWorker({
      repository, mqtt, enableResultAcks: process.env.SMSRELAY_RESULT_ACKS_ENABLED === 'true',
    });
    mqtt.on('message', (topic, bytes) => {
      worker.handleMessage(topic, bytes).catch((error) => {
        console.error(`customer_mqtt device_event=processing_failed error=${safeErrorCode(error)}`);
      });
    });
    try {
      await mqtt.connect();
      for (const topic of RESULT_SUBSCRIPTIONS) await mqtt.subscribe(topic);
      console.log('customer_mqtt broker=connected result_subscriptions=active');
      while (running && mqtt.connected) {
        try { await worker.dispatchBatch(); }
        catch (error) { console.error(`customer_mqtt dispatch_cycle=failed error=${safeErrorCode(error)}`); }
        await sleep(2000);
      }
    } catch (error) {
      console.error(`customer_mqtt broker=unavailable error=${safeErrorCode(error)} retry_ms=5000`);
    }
    mqtt.close();
    if (currentClient === mqtt) currentClient = null;
    if (running) await sleep(5000);
  }
  await pool.end();
  console.log('customer_mqtt worker=stopped');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run().catch((error) => {
    console.error(`customer_mqtt startup=failed error=${safeErrorCode(error)}`);
    process.exitCode = 1;
  });
}
