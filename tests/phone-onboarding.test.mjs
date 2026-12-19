import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { normalizeIranianMobile, validateNationalCard, validateProfile } from '../web/phone-onboarding.mjs';

const serverFile = fileURLToPath(new URL('../web/customer-server.mjs', import.meta.url));

test('Iranian mobile normalization accepts local and international forms', () => {
  for (const value of ['09332926862', '989332926862', '+989332926862', '00989332926862', '۰۹۳۳۲۹۲۶۸۶۲']) {
    assert.equal(normalizeIranianMobile(value), '+989332926862');
  }
  for (const value of ['0933292686', '123', '+19999999999', '09332926862x', '']) assert.equal(normalizeIranianMobile(value), null);
});

test('profile and card validation reject malformed personal data', () => {
  const valid = { first_name: 'Parsa', last_name: 'Ahmadi', father_name: 'Ali', birth_date: '2000-01-01', activity: 'Engineering' };
  assert.ok(validateProfile(valid));
  assert.equal(validateProfile({ ...valid, birth_date: '2000-02-31' }), null);
  assert.equal(validateProfile({ ...valid, first_name: '<script>' }), null);
  assert.equal(validateNationalCard(Buffer.alloc(100), 'image/jpeg'), null);
});

test('phone OTP requires selected sender and profile completion before panel access', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'smsrelay-otp-'));
  const sender = createServer(async (req, res) => {
    assert.equal(req.url, '/api/internal/site-otp');
    assert.equal(req.headers.authorization, 'Bearer local-test-token');
    let raw = ''; for await (const chunk of req) raw += chunk;
    sender.sent = JSON.parse(raw);
    res.writeHead(202).end('{}');
  });
  await new Promise((resolve) => sender.listen(0, '127.0.0.1', resolve));
  const senderPort = sender.address().port;
  const port = 4200 + Math.floor(Math.random() * 1000);
  const child = spawn(process.execPath, [serverFile], { env: { ...process.env,
    SMSRELAY_LOCAL_PORT: String(port), SMSRELAY_LOCAL_DATA: join(dir, 'state.json'),
    SMSRELAY_LOCAL_CARD_DIR: join(dir, 'cards'), SMSRELAY_LOCAL_OTP_SECRET: 'A'.repeat(48),
    SMSRELAY_LOCAL_OTP_SENDER_URL: `http://127.0.0.1:${senderPort}/api/internal/site-otp`,
    SMSRELAY_LOCAL_OTP_SENDER_TOKEN: 'local-test-token',
  }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => { child.kill(); sender.close(); await rm(dir, { recursive: true, force: true }); });
  await new Promise((resolve, reject) => {
    child.stdout.on('data', (data) => { if (data.toString().includes('local customer server:')) resolve(); });
    child.once('error', reject); child.once('exit', (code) => reject(new Error(`server exited ${code}`)));
  });
  let cookie = '';
  async function call(path, method = 'GET', body, contentType = 'application/json') {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, { method,
      headers: { cookie, ...(body ? { 'content-type': contentType } : {}) }, body });
    const setCookie = response.headers.get('set-cookie'); if (setCookie) cookie = setCookie.split(';')[0];
    return { status: response.status, data: await response.json() };
  }
  const started = await call('/api/local/auth/phone/start', 'POST', JSON.stringify({ phone: '09332926862' }));
  assert.equal(started.status, 202);
  assert.equal(sender.sent.to, '+989332926862');
  assert.equal((await call('/api/local/auth/phone/start', 'POST', JSON.stringify({ phone: '09332926862' }))).status, 429);
  const code = sender.sent.message.split(': ')[1];
  assert.equal((await call('/api/local/auth/phone/verify', 'POST', JSON.stringify({ phone: '09332926862', challenge_id: started.data.challenge_id, code: '000000' === code ? '111111' : '000000' }))).status, 400);
  const verified = await call('/api/local/auth/phone/verify', 'POST', JSON.stringify({ phone: '09332926862', challenge_id: started.data.challenge_id, code }));
  assert.equal(verified.status, 200); assert.equal(verified.data.next, 'complete-profile');
  assert.equal((await call('/api/local/auth/phone/verify', 'POST', JSON.stringify({ phone: '09332926862', challenge_id: started.data.challenge_id, code }))).status, 400);
  assert.equal((await call('/api/local/devices')).status, 403);
  const profile = { first_name: 'Parsa', last_name: 'Ahmadi', father_name: 'Ali', birth_date: '2000-01-01', activity: 'Engineering' };
  assert.equal((await call('/api/local/onboarding/profile', 'PUT', JSON.stringify(profile))).data.user.profile_complete, false);
  assert.equal((await call('/api/local/devices')).status, 403);
  assert.equal((await call('/api/local/onboarding/card', 'PUT', Buffer.alloc(100), 'image/jpeg')).status, 400);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(100), Buffer.from([0xff, 0xd9])]);
  assert.equal((await call('/api/local/onboarding/card', 'PUT', jpeg, 'image/jpeg')).data.user.profile_complete, true);
  assert.equal((await call('/api/local/devices')).status, 200);
  const persisted = await readFile(join(dir, 'state.json'), 'utf8');
  assert.equal(persisted.includes(code), false);
  assert.equal((await readdir(join(dir, 'cards'))).length, 1);
});
