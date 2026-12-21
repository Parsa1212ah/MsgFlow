import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { handle, normalizeRecipient, passwordHash, pool, validDeviceUid, validSmsBody, verifyPassword } from '../web/customer-api.mjs';

test('production API normalizes supported Iranian mobile formats', () => {
  for (const [input, expected] of [
    ['09332926862', '+989332926862'],
    ['989332926862', '+989332926862'],
    ['+989332926862', '+989332926862'],
    ['00989332926862', '+989332926862'],
  ]) assert.equal(normalizeRecipient(input), expected);
  for (const input of ['', '0933292686', '098332926862', '+00012345678', 'not-a-number']) {
    assert.equal(normalizeRecipient(input), null, `invalid recipient: ${input}`);
  }
});

test('production API password hashes verify without storing plaintext', () => {
  const password = 'a-long-production-password';
  const encoded = passwordHash(password);
  assert.notEqual(encoded, password);
  assert.equal(verifyPassword(password, encoded), true);
  assert.equal(verifyPassword('wrong-password', encoded), false);
});

test('production API validates device IDs and bounded Persian SMS bodies', () => {
  assert.equal(validDeviceUid('esp32-test-device'), true);
  for (const invalid of ['', 'short', 'device/other', 'device with spaces', 'x'.repeat(129)]) assert.equal(validDeviceUid(invalid), false);
  assert.equal(validSmsBody('سلام، پیام آزمایشی'), true);
  for (const invalid of ['', '   ', 'x'.repeat(513), '\0', 'emoji 😀']) assert.equal(validSmsBody(invalid), false);
});

test('message POST writes tenant message and device command in one transaction', async () => {
  const originalConnect = pool.connect;
  const organizationId = 'c0a80123-0000-4000-8000-000000000010';
  const userId = 'c0a80123-0000-4000-8000-000000000011';
  const deviceId = 'c0a80123-0000-4000-8000-000000000012';
  const messageId = 'c0a80123-0000-4000-8000-000000000013';
  const deviceUid = 'esp32-test-device';
  const calls = [];
  let followsSiteDevice = false;
  const authClient = {
    async query(sql) {
      if (sql.includes('FROM app.api_keys')) return { rows:[{ created_by:userId, organization_id:organizationId, device_id:deviceId, follows_site_device:followsSiteDevice }] };
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql)) return { rows: [] };
      if (sql.includes('FROM app.sessions s JOIN app.users')) return { rows: [{ user_id: userId, id: userId, email: 'owner@example.test', display_name: 'Owner', disabled_at: null }], rowCount: 1 };
      if (sql.includes('FROM app.organization_members')) return { rows: [{ organization_id: organizationId, role: 'owner' }], rowCount: 1 };
      if (sql.includes('set_config')) return { rows: [] };
      if (sql.includes('UPDATE app.sessions')) return { rows: [], rowCount: 1 };
      throw new Error(`unexpected auth SQL: ${sql}`);
    },
    release() {},
  };
  const messageClient = {
    async query(sql, params = []) {
      if (sql.includes('UPDATE app.api_keys')) return { rowCount:1 };
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql)) return { rows: [] };
      if (sql.includes('set_config')) return { rows: [] };
      if (sql.includes('SELECT id,device_uid,status FROM app.devices')) return { rows: [{ id: deviceId, device_uid: deviceUid, status: 'online' }], rowCount: 1 };
      if (sql.includes('INSERT INTO app.messages')) {
        calls.push(['message', params]);
        return { rows: [{ id: messageId, device_id: deviceId, recipient_e164: '+989332926862', body: 'سلام', encoding: 'ucs2', status: 'queued', created_at: new Date().toISOString(), updated_at: new Date().toISOString(), expires_at: params[6] }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO app.outbox_events')) {
        calls.push(['outbox', params]);
        return { rows: [], rowCount: 1 };
      }
      throw new Error(`unexpected message SQL: ${sql}`);
    },
    release() {},
  };
  let connection = 0;
  pool.connect = async () => (++connection === 1 ? authClient : messageClient);
  const response = {
    status: 0, headers: {}, body: '',
    setHeader(name, value) { this.headers[name] = value; },
    writeHead(status, headers) { this.status = status; Object.assign(this.headers, headers); },
    end(value) { this.body = value; },
  };
  const payload = { to: '09332926862', text: 'سلام', device_id: deviceId, idempotency_key: 'web-test-key-0001' };
  const request = {
    method: 'POST', url: '/api/v1/messages', headers: { cookie: 'smsrelay_session=test-session' },
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify(payload)); },
  };
  try {
    await handle(request, response);
    assert.equal(response.status, 202);
    const body = JSON.parse(response.body);
    assert.equal(body.dispatched, false);
    assert.equal(body.message.status, 'queued');
    assert.equal(calls.length, 2);
    const [outbox] = calls[1].slice(1);
    assert.equal(outbox[4], `smsrelay/v1/devices/${deviceUid}/commands`);
    assert.deepEqual(Object.keys(outbox[5]).sort(), ['command_id', 'expires_at', 'text', 'to', 'type', 'version']);
    assert.equal(outbox[5].type, 'sms.send');
    assert.equal(outbox[5].text, 'سلام');
    assert.equal(JSON.stringify(outbox[5]).includes(deviceId), false);
    request.headers.authorization = 'Bearer invalid';
    await handle(request,response);
    assert.equal(response.status,401);
    request.headers.authorization = 'Bearer smsr_live_' + 'a'.repeat(32);
    connection = 0;
    await handle(request,response);
    assert.equal(response.status,202);
    delete payload.device_id;
    connection = 0;
    await handle(request,response);
    assert.equal(response.status,202);
    assert.equal(JSON.parse(response.body).message.device_id, deviceId);
    payload.device_id = 'c0a80123-0000-4000-8000-000000000099';
    connection = 0;
    await handle(request,response);
    assert.equal(response.status,403);
    followsSiteDevice = true;
    connection = 0;
    await handle(request,response);
    assert.equal(response.status,202);
    assert.equal(JSON.parse(response.body).message.device_id,deviceId);
    delete payload.device_id;
    request.url = '/api/v1/devices';
    await handle(request,response);
    assert.equal(response.status,403);
  } finally { pool.connect = originalConnect; }
});

test('device ping POST queues a non-SMS command for an online tenant-owned device', async () => {
  const originalConnect = pool.connect;
  const organizationId = 'c0a80123-0000-4000-8000-000000000020';
  const userId = 'c0a80123-0000-4000-8000-000000000021';
  const deviceId = 'c0a80123-0000-4000-8000-000000000022';
  const deviceUid = 'esp32-test-device';
  let outboxParams;
  const authClient = {
    async query(sql) {
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql)) return { rows: [] };
      if (sql.includes('FROM app.sessions s JOIN app.users')) return { rows: [{ user_id: userId, id: userId, email: 'owner@example.test', display_name: 'Owner', disabled_at: null }], rowCount: 1 };
      if (sql.includes('FROM app.organization_members')) return { rows: [{ organization_id: organizationId, role: 'owner' }], rowCount: 1 };
      if (sql.includes('set_config')) return { rows: [] };
      if (sql.includes('UPDATE app.sessions')) return { rows: [], rowCount: 1 };
      throw new Error(`unexpected auth SQL: ${sql}`);
    },
    release() {},
  };
  const commandClient = {
    async query(sql, params = []) {
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql) || sql.includes('set_config')) return { rows: [] };
      if (sql.includes('SELECT id,device_uid,status,last_seen_at FROM app.devices')) return { rows: [{ id: deviceId, device_uid: deviceUid, status: 'online', last_seen_at: new Date() }], rowCount: 1 };
      if (sql.includes('SELECT id FROM app.outbox_events')) return { rows: [], rowCount: 0 };
      if (sql.includes('INSERT INTO app.outbox_events')) { outboxParams = params; return { rows: [], rowCount: 1 }; }
      throw new Error(`unexpected ping SQL: ${sql}`);
    },
    release() {},
  };
  let connection = 0;
  pool.connect = async () => (++connection === 1 ? authClient : commandClient);
  const response = {
    status: 0, headers: {}, body: '',
    setHeader(name, value) { this.headers[name] = value; },
    writeHead(status, headers) { this.status = status; Object.assign(this.headers, headers); },
    end(value) { this.body = value; },
  };
  const request = {
    method: 'POST', url: '/api/v1/devices/ping', headers: { cookie: 'smsrelay_session=test-session' },
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ device_id: deviceId })); },
  };
  try {
    await handle(request, response);
    assert.equal(response.status, 202);
    const body = JSON.parse(response.body);
    assert.equal(body.status, 'queued');
    assert.equal(body.device_received, false);
    assert.equal(outboxParams[2], deviceId);
    assert.equal(outboxParams[3], `smsrelay/v1/devices/${deviceUid}/commands`);
    assert.equal(outboxParams[4].type, 'device.ping');
    assert.equal(outboxParams[4].command_id, body.command_id);
  } finally { pool.connect = originalConnect; }
});

test('device ping status reports a device PONG separately from broker queue state', async () => {
  const originalConnect = pool.connect;
  const organizationId = 'c0a80123-0000-4000-8000-000000000030';
  const userId = 'c0a80123-0000-4000-8000-000000000031';
  const deviceId = 'c0a80123-0000-4000-8000-000000000032';
  const commandId = 'c0a80123-0000-4000-8000-000000000033';
  let connection = 0;
  const authClient = {
    async query(sql) {
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql) || sql.includes('set_config')) return { rows: [] };
      if (sql.includes('FROM app.sessions s JOIN app.users')) return { rows: [{ user_id: userId, id: userId, email: 'owner@example.test', display_name: 'Owner', disabled_at: null }], rowCount: 1 };
      if (sql.includes('FROM app.organization_members')) return { rows: [{ organization_id: organizationId, role: 'owner' }], rowCount: 1 };
      if (sql.includes('UPDATE app.sessions')) return { rows: [], rowCount: 1 };
      throw new Error(`unexpected auth SQL: ${sql}`);
    },
    release() {},
  };
  const statusClient = {
    async query(sql, params = []) {
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql) || sql.includes('set_config')) return { rows: [] };
      if (sql.includes('FROM app.outbox_events e') && sql.includes('app.shared_ping_received')) {
        assert.deepEqual(params, [commandId, deviceId, organizationId]);
        return { rows: [{ status: 'published', device_received: true }], rowCount: 1 };
      }
      throw new Error(`unexpected status SQL: ${sql}`);
    },
    release() {},
  };
  pool.connect = async () => (++connection === 1 ? authClient : statusClient);
  const response = {
    status: 0, headers: {}, body: '',
    setHeader(name, value) { this.headers[name] = value; },
    writeHead(status, headers) { this.status = status; Object.assign(this.headers, headers); },
    end(value) { this.body = value; },
  };
  const request = {
    method: 'GET', url: `/api/v1/devices/ping-status?command_id=${commandId}&device_id=${deviceId}`,
    headers: { cookie: 'smsrelay_session=test-session' },
    async *[Symbol.asyncIterator]() {},
  };
  try {
    await handle(request, response);
    assert.equal(response.status, 200);
    assert.deepEqual(JSON.parse(response.body), { command_id: commandId, status: 'pong', device_received: true });
  } finally { pool.connect = originalConnect; }
});

test('device bootstrap hello is identity-bound and safely accepts retries until token expiry', async () => {
  const originalConnect = pool.connect;
  const rawToken = 'a'.repeat(64);
  const expectedHash = createHash('sha256').update(rawToken).digest();
  let credentialActive = true;
  const client = {
    async query(sql, params = []) {
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK' || sql.includes('set_config')) return { rows: [] };
      if (sql.includes("c.credential_type='bootstrap_token'")) {
        assert.equal(params[0], 'esp32-test-device');
        assert.deepEqual(params[1], expectedHash);
        return { rows: credentialActive ? [{ id: 'device-row', organization_id: null, status: 'unclaimed' }] : [] };
      }
      if (sql.includes('UPDATE app.devices')) {
        return { rows: [{ device_uid: 'esp32-test-device', status: 'unclaimed', organization_id: null }] };
      }
      throw new Error(`unexpected SQL: ${sql}`);
    },
    release() {},
  };
  pool.connect = async () => client;
  const request = () => ({
    method: 'POST', url: '/api/v1/device/hello',
    headers: { authorization: `Bearer ${rawToken}` },
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ device_uid: 'esp32-test-device', firmware_version: 'test' })); },
  });
  const response = () => ({
    status: 0, headers: {}, body: '',
    writeHead(status, headers) { this.status = status; this.headers = headers; },
    end(value) { this.body = value; },
  });
  try {
    const first = response();
    await handle(request(), first);
    assert.equal(first.status, 200);
    assert.equal(JSON.parse(first.body).accepted, true);
    assert.equal(JSON.parse(first.body).device_uid, 'esp32-test-device');

    const retry = response();
    await handle(request(), retry);
    assert.equal(retry.status, 200, 'a lost HTTPS response must not strand the device');
    assert.equal(JSON.parse(retry.body).accepted, true);

    credentialActive = false;
    const expired = response();
    await handle(request(), expired);
    assert.equal(expired.status, 401);
    assert.deepEqual(JSON.parse(expired.body), { error: 'DEVICE_AUTH_FAILED' });
  } finally {
    pool.connect = originalConnect;
  }
});
