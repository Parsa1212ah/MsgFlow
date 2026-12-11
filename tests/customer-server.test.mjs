import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const serverFile = fileURLToPath(new URL('../web/customer-server.mjs', import.meta.url));

async function waitForServer(child) {
  await new Promise((resolve, reject) => {
    let output = '';
    const onData = (chunk) => { output += chunk.toString(); if (output.includes('SMSRelay local customer server:')) { child.stdout.off('data', onData); resolve(); } };
    child.stdout.on('data', onData);
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error(`server exited ${code}: ${output}`)));
  });
}

test('local customer backend supports account, device, message and API preview flows', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'smsrelay-customer-'));
  const dataFile = join(directory, 'state.json');
  const port = 4187;
  const child = spawn(process.execPath, [serverFile], { env: { ...process.env, SMSRELAY_LOCAL_PORT: String(port), SMSRELAY_LOCAL_DATA: dataFile }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => { child.kill(); await rm(directory, { recursive: true, force: true }); });
  await waitForServer(child);
  const cookieJar = { value: '' };
  async function call(path, options = {}) {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, { ...options, headers: { 'content-type': 'application/json', cookie: cookieJar.value, ...(options.headers || {}) } });
    const setCookie = response.headers.get('set-cookie'); if (setCookie) cookieJar.value = setCookie.split(';')[0];
    return { response, data: await response.json() };
  }
  assert.equal((await call('/api/local/health')).data.productionConnected, false);
  const registered = await call('/api/local/register', { method: 'POST', body: JSON.stringify({ name: 'Local Tester', email: 'tester@example.test', password: 'a-secure-local-password' }) });
  assert.equal(registered.response.status, 201);
  assert.equal((await call('/api/local/me')).data.user.email, 'tester@example.test');
  assert.equal((await call('/api/local/devices/claim', { method: 'POST', body: JSON.stringify({ code: 'ABC12345' }) })).response.status, 201);
  const queued = await call('/api/local/messages', { method: 'POST', body: JSON.stringify({ to: '+989332926862', text: 'پیام محلی' }) });
  assert.equal(queued.response.status, 202); assert.equal(queued.data.sentToModem, false);
  assert.match((await call('/api/local/api-keys', { method: 'POST', body: '{}' })).data.key, /^local_/);
  assert.equal((await call('/api/local/logout', { method: 'POST', body: '{}' })).response.status, 200);
  assert.equal((await call('/api/local/me')).response.status, 401);
  assert.equal((await fetch(`http://127.0.0.1:${port}/customer-server.mjs`)).status, 404);
  assert.equal((await fetch(`http://127.0.0.1:${port}/.local-customer-data.json`)).status, 404);
  const persisted = await readFile(dataFile, 'utf8'); assert.equal(persisted.includes('a-secure-local-password'), false);
});
