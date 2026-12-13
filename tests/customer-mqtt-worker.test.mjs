import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDevicePingCommand, buildSmsCommand, CustomerMqttRepository, CustomerMqttWorker, parseDeviceMessageEvent } from '../web/customer-mqtt-worker.mjs';

const deviceUid = 'esp32-test-device';
const messageId = 'c0a80123-0000-4000-8000-000000000001';
const eventId = 'c0a80123-0000-4000-8000-000000000002';

test('buildSmsCommand uses a device-scoped topic, expiry and only the message contract', () => {
  const command = buildSmsCommand({
    message_id: messageId,
    device_uid: deviceUid,
    recipient_e164: '+989332926862',
    body: 'سلام',
    expires_at: new Date(Date.now() + 60_000),
  });
  assert.equal(command.topic, `smsrelay/v1/devices/${deviceUid}/commands`);
  assert.deepEqual(Object.keys(command.payload).sort(), ['command_id', 'expires_at', 'text', 'to', 'type', 'version']);
  assert.equal(command.payload.command_id, messageId);
  assert.equal(command.payload.type, 'sms.send');
  assert.equal(command.payload.text, 'سلام');
  assert.ok(command.payload.expires_at > Math.floor(Date.now() / 1000));
});

test('buildSmsCommand rejects unsafe device IDs, phone numbers, non-BMP text and expired work', () => {
  const base = { message_id: messageId, device_uid: deviceUid, recipient_e164: '+989332926862', body: 'سلام', expires_at: new Date(Date.now() + 60_000) };
  for (const patch of [
    { device_uid: 'device/other' },
    { recipient_e164: '09332926862' },
    { body: 'emoji 😀' },
    { body: 'x'.repeat(513) },
    { expires_at: new Date(Date.now() - 1000) },
  ]) assert.throws(() => buildSmsCommand({ ...base, ...patch }));
});

test('buildDevicePingCommand preserves the harmless command contract and expiry', () => {
  const commandId = 'c0a80123-0000-4000-8000-000000000003';
  const command = buildDevicePingCommand({
    aggregate_type: 'device', event_type: 'device.ping', device_uid: deviceUid,
    payload: { version: 1, command_id: commandId, type: 'device.ping', expires_at: Math.floor(Date.now() / 1000) + 60 },
  });
  assert.equal(command.topic, `smsrelay/v1/devices/${deviceUid}/commands`);
  assert.equal(command.commandId, commandId);
  assert.equal(command.payload.type, 'device.ping');
  assert.throws(() => buildDevicePingCommand({ aggregate_type: 'message', event_type: 'device.ping', device_uid: deviceUid, payload: command.payload }));
});

test('parseDeviceMessageEvent accepts sanitized modem outcome events only', () => {
  const payload = JSON.stringify({
    version: 1,
    type: 'sms.result',
    event_id: eventId,
    command_id: messageId,
    status: 'MODEM_ACCEPTED',
    receipt_verified: false,
  });
  const event = parseDeviceMessageEvent(`smsrelay/v1/devices/${deviceUid}/events/message`, Buffer.from(payload));
  assert.equal(event.deviceUid, deviceUid);
  assert.equal(event.eventId, eventId);
  assert.equal(event.commandId, messageId);
  assert.equal(event.status, 'MODEM_ACCEPTED');
  assert.equal(event.kind, 'sms');
  assert.equal(event.payload.receipt_verified, false);
});

test('parseDeviceMessageEvent accepts a strict device ping result on its device event topic', () => {
  const payload = JSON.stringify({ version: 1, type: 'device.ping.result', event_id: eventId, command_id: messageId, status: 'PONG' });
  const event = parseDeviceMessageEvent(`smsrelay/v1/devices/${deviceUid}/events/device`, Buffer.from(payload));
  assert.equal(event.kind, 'device.ping');
  assert.equal(event.status, 'PONG');
  assert.equal(event.payload.type, 'device.ping.result');
  assert.equal(event.payload.receipt_verified, undefined);
  assert.equal(parseDeviceMessageEvent(`smsrelay/v1/devices/${deviceUid}/events/device`, Buffer.from(JSON.stringify({ ...JSON.parse(payload), debug: 'extra' }))), null);
});

test('parseDeviceMessageEvent accepts a strict device online event for presence refresh', () => {
  const payload = JSON.stringify({ version: 1, type: 'device.online', event_id: eventId });
  const topic = `smsrelay/v1/devices/${deviceUid}/events/device`;
  const event = parseDeviceMessageEvent(topic, Buffer.from(payload));
  assert.equal(event.kind, 'device.status');
  assert.equal(event.deviceUid, deviceUid);
  assert.equal(event.status, 'ONLINE');
  assert.equal(event.commandId, null);
  assert.equal(parseDeviceMessageEvent(topic, Buffer.from(JSON.stringify({ ...JSON.parse(payload), status: 'ONLINE' }))), null);
});

test('repository records device.online as tenant-scoped presence without requiring a command', async () => {
  const queries = [];
  const client = {
    async query(sql) {
      queries.push(sql);
      if (sql.includes('SELECT id, organization_id FROM app.devices')) {
        return { rows: [{ id: 'device-row', organization_id: 'tenant-row' }] };
      }
      if (sql.includes('INSERT INTO app.device_events')) return { rowCount: 1, rows: [{ id: 'event-row' }] };
      return { rowCount: 1, rows: [] };
    },
    release() {},
  };
  const repository = new CustomerMqttRepository({ async connect() { return client; } });
  const event = parseDeviceMessageEvent(
    `smsrelay/v1/devices/${deviceUid}/events/device`,
    Buffer.from(JSON.stringify({ version: 1, type: 'device.online', event_id: eventId })),
  );
  assert.deepEqual(await repository.recordDeviceEvent(event), { accepted: true, duplicate: false });
  assert.ok(queries.some((sql) => sql.includes("status IN ('claim_pending','online','offline')") && sql.includes('FOR UPDATE')));
  assert.ok(queries.some((sql) => sql.includes('INSERT INTO app.device_events')));
  assert.equal(queries.some((sql) => sql.includes('FROM app.messages')), false);
});

test('repository serializes SMS dispatch per device while a send is active or uncertain', async () => {
  const queries = [];
  const client = {
    async query(sql, params) {
      queries.push({ sql, params });
      return { rows: [], rowCount: 0 };
    },
    release() {},
  };
  const repository = new CustomerMqttRepository({ async connect() { return client; } });
  assert.deepEqual(await repository.claimBatch(), []);
  const leaseQuery = queries.find(({ sql }) => sql.includes('SELECT e.id AS event_id'));
  assert.ok(leaseQuery.sql.includes("active_message.status IN ('dispatched','unknown')"));
  assert.ok(leaseQuery.sql.includes("active_event.status='publishing'"));
  assert.equal(leaseQuery.params[0], 1);
});

test('parseDeviceMessageEvent rejects malformed, cross-topic, oversized and misleading outcomes', () => {
  const topic = `smsrelay/v1/devices/${deviceUid}/events/message`;
  const valid = { version: 1, type: 'sms.result', event_id: eventId, command_id: messageId, status: 'MODEM_ACCEPTED', receipt_verified: false };
  assert.equal(parseDeviceMessageEvent(`smsrelay/v1/devices/other/device/events/message`, Buffer.from(JSON.stringify(valid))), null);
  assert.equal(parseDeviceMessageEvent(`${topic}/extra`, Buffer.from(JSON.stringify(valid))), null);
  assert.equal(parseDeviceMessageEvent(topic, Buffer.alloc(2049)), null);
  assert.equal(parseDeviceMessageEvent(topic, Buffer.from('{')), null);
  assert.equal(parseDeviceMessageEvent(topic, Buffer.from(JSON.stringify({ ...valid, receipt_verified: true }))), null);
  assert.equal(parseDeviceMessageEvent(topic, Buffer.from(JSON.stringify({ ...valid, status: 'DELIVERED' }))), null);
  assert.equal(parseDeviceMessageEvent(topic, Buffer.from(JSON.stringify({ ...valid, error_code: 'contains unsafe details!' }))), null);
});

test('worker records broker PUBACK as dispatched, not delivered', async () => {
  const pending = { eventId: 'evt-1', leaseToken: 'lease-1', topic: `smsrelay/v1/devices/${deviceUid}/commands`, payload: { type: 'sms.send', command_id: messageId } };
  const calls = [];
  const repository = {
    async claimBatch() { return [pending]; },
    async markPublished(item) { calls.push(['published', item.eventId]); return true; },
    async markPublishUnknown() { calls.push(['unknown']); },
  };
  const mqtt = { async publishQos1(topic, payload) { calls.push(['publish', topic, JSON.parse(payload).command_id]); } };
  const logger = { info(message) { calls.push(['info', message]); }, warn() {}, error() {} };
  const worker = new CustomerMqttWorker({ repository, mqtt, logger });
  assert.deepEqual(await worker.dispatchBatch(), { claimed: 1, published: 1 });
  assert.equal(calls[0][0], 'publish');
  assert.deepEqual(calls[1], ['published', 'evt-1']);
  assert.ok(calls[2][1].includes('broker_accepted'));
});

test('worker publishes harmless device pings without an SMS destination or body', async () => {
  const commandId = 'c0a80123-0000-4000-8000-000000000003';
  const pending = {
    eventId: 'ping-event', leaseToken: 'ping-lease',
    topic: `smsrelay/v1/devices/${deviceUid}/commands`,
    payload: { version: 1, command_id: commandId, type: 'device.ping', expires_at: Math.floor(Date.now() / 1000) + 60 },
  };
  const calls = [];
  const repository = {
    async claimBatch() { return [pending]; },
    async markPublished(item) { calls.push(['published', item.eventId]); return true; },
    async markPublishUnknown() { assert.fail('known ping publish must not be marked unknown'); },
  };
  const mqtt = { async publishQos1(topic, payload) { calls.push(['publish', topic, JSON.parse(payload)]); } };
  const worker = new CustomerMqttWorker({ repository, mqtt, logger: { info() {}, warn() {}, error() {} } });
  assert.deepEqual(await worker.dispatchBatch(), { claimed: 1, published: 1 });
  assert.equal(calls[0][1], pending.topic);
  assert.equal(calls[0][2].type, 'device.ping');
  assert.equal('to' in calls[0][2], false);
  assert.equal('text' in calls[0][2], false);
  assert.deepEqual(calls[1], ['published', 'ping-event']);
});

test('worker makes one publication attempt and records an unknown broker outcome without retry', async () => {
  const pending = { eventId: 'evt-2', leaseToken: 'lease-2', topic: `smsrelay/v1/devices/${deviceUid}/commands`, payload: { type: 'sms.send', command_id: messageId } };
  const calls = [];
  const repository = {
    async claimBatch() { return [pending]; },
    async markPublished() { calls.push('published'); },
    async markPublishUnknown(item, code) { calls.push(['unknown', item.eventId, code]); },
  };
  const mqtt = { async publishQos1() { calls.push('publish'); throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }); } };
  const logger = { info() {}, warn() {}, error(message) { calls.push(message); } };
  const worker = new CustomerMqttWorker({ repository, mqtt, logger });
  assert.deepEqual(await worker.dispatchBatch(), { claimed: 1, published: 0 });
  assert.deepEqual(calls.slice(0, 2), ['publish', ['unknown', 'evt-2', 'ETIMEDOUT']]);
  assert.ok(calls[2].includes('automatic_republish=false'));
});

test('worker validates and records device result events without logging payloads', async () => {
  const calls = [];
  const repository = { async recordDeviceEvent(event) { calls.push(event); return { accepted: true, duplicate: false }; } };
  const logger = { info(message) { calls.push(message); }, warn() {}, error() {} };
  const worker = new CustomerMqttWorker({ repository, mqtt: {}, logger });
  const payload = JSON.stringify({ version: 1, type: 'sms.result', event_id: eventId, command_id: messageId, status: 'OUTCOME_UNKNOWN', receipt_verified: false });
  const result = await worker.handleMessage(`smsrelay/v1/devices/${deviceUid}/events/message`, Buffer.from(payload));
  assert.equal(result.accepted, true);
  assert.equal(calls[0].status, 'OUTCOME_UNKNOWN');
  assert.ok(calls[1].includes('device_event=recorded'));
  assert.ok(!calls[1].includes(payload));
});

test('result acknowledgement follows DB commit, reacks duplicates and never acks rejected events', async () => {
  const calls = [];
  const outcomes = [
    { accepted: true, duplicate: false },
    { accepted: true, duplicate: true },
    { accepted: false, reason: 'EVENT_ID_CONFLICT' },
  ];
  const repository = {
    async recordDeviceEvent() {
      calls.push('db_committed');
      return outcomes.shift();
    },
  };
  const mqtt = {
    async publishQos1(topic, body) {
      calls.push(['ack', topic, JSON.parse(body)]);
    },
  };
  const logger = { info() {}, warn() {}, error() {} };
  const worker = new CustomerMqttWorker({ repository, mqtt, logger, enableResultAcks: true });
  const topic = `smsrelay/v1/devices/${deviceUid}/events/message`;
  const payload = Buffer.from(JSON.stringify({
    version: 1, type: 'sms.result', event_id: eventId,
    command_id: messageId, status: 'MODEM_ACCEPTED', receipt_verified: false,
  }));
  assert.equal((await worker.handleMessage(topic, payload)).accepted, true);
  assert.deepEqual(calls, ['db_committed', ['ack', `smsrelay/v1/devices/${deviceUid}/commands`, {
    version: 1, type: 'sms.result.ack', command_id: messageId, event_id: eventId,
  }]]);
  assert.deepEqual(await worker.handleMessage(topic, payload), { accepted: true, duplicate: true });
  assert.equal(calls.filter((call) => Array.isArray(call)).length, 2);
  assert.deepEqual(await worker.handleMessage(topic, payload), { accepted: false, reason: 'EVENT_ID_CONFLICT' });
  assert.equal(calls.filter((call) => Array.isArray(call)).length, 2);
});

test('ack publish failure retains the committed result for later identical replay', async () => {
  const errors = [];
  const worker = new CustomerMqttWorker({
    repository: { async recordDeviceEvent() { return { accepted: true, duplicate: false }; } },
    mqtt: { async publishQos1() { throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }); } },
    logger: { info() {}, warn() {}, error(message) { errors.push(message); } },
    enableResultAcks: true,
  });
  const payload = Buffer.from(JSON.stringify({
    version: 1, type: 'sms.result', event_id: eventId,
    command_id: messageId, status: 'MODEM_ACCEPTED', receipt_verified: false,
  }));
  assert.deepEqual(await worker.handleMessage(
    `smsrelay/v1/devices/${deviceUid}/events/message`, payload,
  ), { accepted: true, duplicate: false });
  assert.equal(errors.length, 1);
  assert.ok(errors[0].includes('result_ack=unconfirmed'));
  assert.ok(!errors[0].includes(messageId));
});
