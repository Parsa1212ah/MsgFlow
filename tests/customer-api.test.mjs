import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { handle, normalizeRecipient, passwordHash, pool, verifyPassword } from '../web/customer-api.mjs';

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
