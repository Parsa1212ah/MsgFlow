import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { configFromEnv, createAdminServer, makePasswordHash, normalizeTestDestination, validateSmsMessage } from '../web/admin-server.mjs';
import { MqttWssClient } from '../web/mqtt-wss-client.mjs';

const ORIGIN = 'https://smsrelay.ir';
const DEVICE_UID = 'esp32-ec94cb6d7380';
const SECOND_DEVICE_UID = 'esp32-0123456789ab';
const COMMAND_TOPIC = `smsrelay/v1/devices/${DEVICE_UID}/commands`;
const RESULT_TOPIC = `smsrelay/v1/devices/${DEVICE_UID}/events/message`;
const DEVICE_TOPIC = `smsrelay/v1/devices/${DEVICE_UID}/events/device`;
const commandTopic = (uid) => `smsrelay/v1/devices/${uid}/commands`;
const messageTopic = (uid) => `smsrelay/v1/devices/${uid}/events/message`;
const deviceTopic = (uid) => `smsrelay/v1/devices/${uid}/events/device`;
const ADMIN_PASSWORD = 'admin-password-used-only-by-this-test';
const WEB_ROOT = fileURLToPath(new URL('../web/', import.meta.url));

test('main-device grant list and removal require an authenticated administrator', async t => {
  const { url } = await setup(t);
  assert.equal((await fetch(url + '/api/admin/site-device-grants')).status, 401);
  const response = await fetch(url + '/api/admin/device-share', {
    method:'POST', headers:{origin:ORIGIN,'content-type':'application/json'},
    body:JSON.stringify({action:'revoke',organizationId:'c0a80123-0000-4000-8000-000000000030'})
  });
  assert.equal(response.status, 401);
  const cookie = await login(url);
  const { data } = await getStatus(url, cookie);
  const invalid = await fetch(url + '/api/admin/device-share', {
    method:'POST', headers:{origin:ORIGIN,cookie,'x-csrf-token':data.csrfToken,'content-type':'application/json'},
    body:JSON.stringify({action:'revoke',organizationId:'invalid'})
  });
  assert.equal(invalid.status, 400);
});

test('site device sharing requires an admin session, CSRF and the selected device', async (t) => {
  const { service, url } = await setup(t);
  service.state.siteDeviceUid = DEVICE_UID;
  const body = JSON.stringify({ action:'grant', deviceUid:SECOND_DEVICE_UID, phone:'+989121234567' });
  const send = headers => fetch(url + '/api/admin/device-share', {
    method:'POST', headers:{ 'content-type':'application/json', ...headers }, body
  });
  assert.equal((await send({ origin:ORIGIN })).status, 401);
  const cookie = await login(url);
  const { data } = await getStatus(url, cookie);
  assert.equal((await send({ origin:ORIGIN, cookie })).status, 403);
  assert.equal((await send({ origin:ORIGIN, cookie, 'x-csrf-token':data.csrfToken })).status, 400);
});

test('site OTP uses the selected online device once and hides its text from admin history', async (t) => {
  const { service, url, publishes } = await setup(t);
  const previous = process.env.SMSRELAY_SITE_OTP_TOKEN;
  process.env.SMSRELAY_SITE_OTP_TOKEN = 'local-test-bridge-secret';
  t.after(() => { if (previous === undefined) delete process.env.SMSRELAY_SITE_OTP_TOKEN; else process.env.SMSRELAY_SITE_OTP_TOKEN = previous; });
  service.state.siteDeviceUid = DEVICE_UID;
  service.state.deviceLastSeenAtByUid[DEVICE_UID] = new Date().toISOString();
  const requestId = randomUUID();
  const send = () => fetch(`${url}/api/internal/site-otp`, { method: 'POST', headers: {
    authorization: 'Bearer local-test-bridge-secret', 'content-type': 'application/json',
  }, body: JSON.stringify({ requestId, to: '+989332926862', code: '123456', expiresAt: Date.now() + 299_000 }) });
  assert.equal((await send()).status, 202);
  assert.equal(publishes.filter((item) => item.payload.command_id === requestId && item.payload.type === 'sms.send').length, 1);
  assert.equal((await send()).status, 409);
  assert.equal(service.publicStatus({ csrf: 'test' }).attempts.length, 0);
  assert.equal(readFileSync(service.config.stateFile, 'utf8').includes('123456'), false);
  const recovered = createAdminServer({ config: service.config, getMqttState: () => ({ ready: false }) });
  assert.equal(recovered.state.attempts.some((attempt) => attempt.id === requestId), true);
});

test('admin SMS message validation follows the ESP32 bounded UCS-2 policy', () => {
  assert.equal(validateSmsMessage('سلام جدید'), 'سلام جدید');
  assert.throws(() => validateSmsMessage(''), /INVALID_SMS_MESSAGE/);
  assert.throws(() => validateSmsMessage('😀'), /SMS_MESSAGE_UNSUPPORTED_CHARACTER/);
  assert.throws(() => validateSmsMessage('\u0000'), /SMS_MESSAGE_INVALID_CONTROL/);
  assert.throws(() => validateSmsMessage('a'.repeat(513)), /SMS_MESSAGE_TOO_LARGE/);
});

test('test destination accepts supported Iranian mobile forms only', () => {
  for (const number of ['09332926862', '989332926862', '+989332926862', '00989332926862', '۰۹۳۳۲۹۲۶۸۶۲']) {
    assert.equal(normalizeTestDestination(number), '+989332926862');
  }
  for (const number of ['', '+12025550123', '0933292686', '09332926862;AT', null]) {
    assert.equal(normalizeTestDestination(number), null);
  }
});

test('an explicit admin test-device list is authoritative, validates exact IDs, and can be empty', () => {
  const credentials = makePasswordHash(ADMIN_PASSWORD, Buffer.alloc(16, 17));
  const env = {
    SMSRELAY_PUBLIC_ORIGIN: ORIGIN,
    SMSRELAY_ADMIN_USER: 'admin',
    SMSRELAY_ADMIN_PASSWORD_SALT: credentials.salt,
    SMSRELAY_ADMIN_PASSWORD_HASH: credentials.hash,
    SMSRELAY_MQTT_URI: 'wss://mqtt.smsrelay.ir/mqtt',
    SMSRELAY_MQTT_USER: 'test-user',
    SMSRELAY_MQTT_PASSWORD: 'never-return-this-secret',
    SMSRELAY_TEST_DEVICE_UID: DEVICE_UID,
    SMSRELAY_TEST_DESTINATION: '+989332926862',
    SMSRELAY_TEST_MESSAGE: 'تست',
    SMSRELAY_WEB_ROOT: WEB_ROOT,
    SMSRELAY_STATE_FILE: join(tmpdir(), 'admin-state-test.json'),
  };
  assert.deepEqual(configFromEnv(env).testDeviceUids, [DEVICE_UID]);
  assert.deepEqual(configFromEnv({ ...env, SMSRELAY_TEST_DEVICE_UIDS: `${SECOND_DEVICE_UID}, ${SECOND_DEVICE_UID}` })
    .testDeviceUids, [SECOND_DEVICE_UID]);
  assert.deepEqual(configFromEnv({ ...env, SMSRELAY_TEST_DEVICE_UIDS: '' }).testDeviceUids, []);
  assert.throws(() => configFromEnv({ ...env, SMSRELAY_TEST_DEVICE_UIDS: undefined }),
    /CONFIG_INVALID_SMSRELAY_TEST_DEVICE_UIDS/);
  assert.throws(() => configFromEnv({ ...env, SMSRELAY_TEST_DEVICE_UIDS: 'esp32-valid-device,+' }),
    /CONFIG_INVALID_SMSRELAY_TEST_DEVICE_UIDS/);
});

test('missing OTP result releases panel without replay', async t => {
  const {service,publishes} = await setup(t);
  const stamp = new Date().toISOString();
  service.state.attempts.push({id:randomUUID(),requestId:randomUUID(),siteOtp:true,
    status:'broker_accepted',createdAt:stamp,updatedAt:stamp,deadlineMs:Date.now()-1,
    destination:'',message:'',receiptVerified:false,resultEventId:null});
  await service.pumpQueue();
  assert.equal(service.state.attempts[0].status,'outcome_unknown');
  assert.equal(service.publicStatus({csrf:'test'}).canSubmit,true);
  assert.equal(publishes.length,0);
});

async function setup(t, brokerReady = true, testDeviceUids = [DEVICE_UID]) {
  const directory = mkdtempSync(join(tmpdir(), 'smsrelay-admin-'));
  let service;
  const publishes = [];
  const probes = [];
  const broker = {
    ready: brokerReady,
    respondToPing: true,
    client: {
      async publishQos1(topic, payload) {
        const decoded = JSON.parse(payload);
        const deviceUid = topic.match(/^smsrelay\/v1\/devices\/([^/]+)\/commands$/)?.[1];
        if (decoded.type === 'device.ping') {
          probes.push(decoded);
          if (broker.respondToPing && deviceUid) await replyPing(service, decoded.command_id, deviceTopic(deviceUid));
          return;
        }
        publishes.push({ topic, payload: decoded });
        if (deviceUid && decoded.type === 'sms.send') {
          await service.handleDeviceMessage(messageTopic(deviceUid), Buffer.from(JSON.stringify({
            version: 1, type: 'sms.result', event_id: randomUUID(),
            command_id: decoded.command_id, status: 'MODEM_ACCEPTED', receipt_verified: false,
          })));
        }
      },
    },
  };
  const credentials = makePasswordHash(ADMIN_PASSWORD, Buffer.alloc(16, 17));
  const config = {
    adminUser: 'admin',
    passwordSalt: Buffer.from(credentials.salt, 'base64'),
    passwordHash: Buffer.from(credentials.hash, 'base64'),
    publicOrigin: ORIGIN,
    mqttUri: 'wss://mqtt.smsrelay.ir/mqtt',
    mqttUser: 'test-user',
    mqttPassword: 'never-return-this-secret',
    deviceUid: DEVICE_UID,
    testDeviceUids,
    destination: '+989332926862',
    message: 'سلام! تست پیامک',
    webRoot: WEB_ROOT,
    stateFile: join(directory, 'state.json'),
    port: 8102,
    bind: '127.0.0.1',
  };
  service = createAdminServer({ config, getMqttState: () => broker,
    manageFactoryDevice: async ({ action }) => ({ ok: action === 'authorize' }) });
  await new Promise((resolveListen, rejectListen) => {
    service.server.once('error', rejectListen);
    service.server.listen(0, '127.0.0.1', resolveListen);
  });
  const url = `http://127.0.0.1:${service.server.address().port}`;
  t.after(async () => {
    clearTimeout(service.timeout);
    service.server.closeAllConnections();
    await new Promise((resolveClose) => service.server.close(resolveClose));
    rmSync(directory, { recursive: true, force: true });
  });
  return { service, url, broker, publishes, probes };
}

async function replyPing(service, commandId, topic = DEVICE_TOPIC) {
  await service.handleDeviceMessage(topic, JSON.stringify({
    version: 1, type: 'device.ping.result', event_id: randomUUID(),
    command_id: commandId, status: 'PONG',
  }));
}

async function waitingRequest(t, deviceUid = DEVICE_UID) {
  const fixture = await setup(t, true, deviceUid === DEVICE_UID ? [DEVICE_UID] : [DEVICE_UID, deviceUid]);
  fixture.broker.respondToPing = false;
  // Simulate unplugging a device immediately after its last heartbeat.
  fixture.service.state.deviceLastSeenAtByUid[deviceUid] = new Date().toISOString();
  if (deviceUid === DEVICE_UID) fixture.service.state.deviceLastSeenAt = fixture.service.state.deviceLastSeenAtByUid[deviceUid];
  const cookie = await login(fixture.url);
  const { data: status } = await getStatus(fixture.url, cookie);
  const headers = { origin: ORIGIN, cookie, 'x-csrf-token': status.csrfToken, 'content-type': 'application/json' };
  const body = { requestId: randomUUID(), confirm: true, deviceUid, message: 'در انتظار دستگاه' };
  const response = await fetch(`${fixture.url}/api/admin/test`, {
    method: 'POST', headers, body: JSON.stringify(body),
  });
  assert.equal(response.status, 202);
  assert.equal((await response.json()).status, 'waiting_device');
  return { ...fixture, headers, body, attempt: fixture.service.state.attempts.at(-1) };
}

test('fresh ping is required even with an online heartbeat; waiting survives restart without publishing SMS', async (t) => {
  const { service, publishes, probes, broker, attempt, url, headers, body } = await waitingRequest(t);
  assert.equal(publishes.length, 0);
  assert.equal(probes.length, 1);
  assert.equal(service.timeout, null, 'the two-minute result timer must not run while offline');
  const duplicate = await fetch(`${url}/api/admin/test`, { method: 'POST', headers, body: JSON.stringify(body) });
  assert.equal((await duplicate.json()).idempotent, true);
  assert.equal(service.state.attempts.length, 1);
  service.markBrokerUnavailable();
  assert.equal(attempt.status, 'waiting_device');
  const restarted = createAdminServer({ config: service.config, getMqttState: () => broker,
    manageFactoryDevice: async () => ({ ok: true }) });
  t.after(() => clearTimeout(restarted.timeout));
  assert.equal(restarted.state.attempts[0].status, 'waiting_device');
  await restarted.pumpQueue();
  assert.equal(publishes.length, 0);
  const probe = restarted.probe;
  await replyPing(restarted, randomUUID());
  await replyPing(restarted, probe.id, 'smsrelay/v1/devices/other/events/device');
  assert.equal(publishes.length, 0);
  broker.client.publishQos1 = async (topic, payload) => {
    const decoded = JSON.parse(payload);
    publishes.push({ topic, payload: decoded });
    if (decoded.type === 'sms.send') {
      assert.equal(JSON.parse(readFileSync(service.config.stateFile)).attempts[0].status, 'queued',
        'publication boundary must be persisted before transport is called');
      assert.equal(decoded.command_id, attempt.id);
      assert.ok(decoded.expires_at > Date.now() / 1000);
    }
  };
  await Promise.all([replyPing(restarted, probe.id), replyPing(restarted, probe.id), restarted.pumpQueue()]);
  assert.equal(publishes.filter((p) => p.payload.type === 'sms.send').length, 1);
  assert.equal(restarted.state.attempts[0].status, 'broker_accepted');
  const afterPublication = createAdminServer({ config: service.config, getMqttState: () => broker });
  assert.equal(afterPublication.state.attempts[0].status, 'outcome_unknown');
  await afterPublication.pumpQueue();
  await replyPing(afterPublication, probe.id);
  assert.equal(publishes.filter((p) => p.payload.type === 'sms.send').length, 1);
});

test('expired readiness replies cannot dispatch, while a new matching reply releases only one SMS', async (t) => {
  const { service, broker, publishes, attempt } = await waitingRequest(t);
  const oldProbe = service.probe;
  oldProbe.deadline = Date.now() - 1;
  await replyPing(service, oldProbe.id);
  assert.equal(publishes.length, 0);
  await service.pumpQueue();
  assert.notEqual(service.probe.id, oldProbe.id);
  const currentProbe = service.probe;
  await replyPing(service, oldProbe.id);
  assert.equal(publishes.length, 0);
  await replyPing(service, currentProbe.id);
  assert.equal(attempt.status, 'modem_accepted');
  await service.pumpQueue();
  broker.ready = false;
  service.markBrokerUnavailable();
  broker.ready = true;
  await service.pumpQueue();
  assert.equal(publishes.filter((p) => p.payload.type === 'sms.send').length, 1);
});

test('changed device authorization stops a waiting SMS before publication', async (t) => {
  const { service, publishes, attempt } = await waitingRequest(t);
  service.manageFactoryDevice = async () => ({ ok: false, error: 'DEVICE_AUTHORIZATION_CHANGED' });
  await replyPing(service, service.probe.id);
  assert.equal(attempt.status, 'not_submitted');
  assert.equal(attempt.resultErrorCode, 'DEVICE_AUTHORIZATION_CHANGED');
  assert.equal(publishes.length, 0);
  await service.pumpQueue();
  assert.equal(publishes.length, 0);
});

test('offline cancellation requires authentication and CSRF, and late PONG cannot revive it', async (t) => {
  const { service, publishes, attempt, url, headers } = await waitingRequest(t);
  const probe = service.probe;
  const body = JSON.stringify({ id: attempt.id });
  assert.equal((await fetch(`${url}/api/admin/cancel`, { method: 'POST', headers: { 'content-type': 'application/json' }, body })).status, 401);
  assert.equal((await fetch(`${url}/api/admin/cancel`, { method: 'POST', headers: { ...headers, 'x-csrf-token': 'wrong' }, body })).status, 403);
  assert.equal((await fetch(`${url}/api/admin/cancel`, { method: 'POST', headers, body })).status, 200);
  await replyPing(service, probe.id);
  await service.pumpQueue();
  assert.equal(attempt.status, 'cancelled');
  assert.equal(publishes.length, 0);
  const restarted = createAdminServer({ config: service.config });
  assert.equal(restarted.state.attempts[0].status, 'cancelled');
});

test('queue expiry and changed device/recipient prevent delayed sends', async (t) => {
  const { service, publishes, attempt } = await waitingRequest(t);
  attempt.queueExpiresAt = new Date(Date.now() - 1).toISOString();
  await service.pumpQueue();
  assert.equal(attempt.status, 'expired');
  assert.equal(publishes.length, 0);
  attempt.status = 'waiting_device';
  attempt.queueExpiresAt = new Date(Date.now() + 60_000).toISOString();
  // The target is bound to the queued request. A later edit to the default
  // cannot redirect it, while a changed persisted target invalidates it.
  service.config = { ...service.config, destination: '+989123456789' };
  await service.pumpQueue();
  assert.equal(attempt.status, 'waiting_device');
  attempt.destination = '+989123456789';
  await service.pumpQueue();
  assert.equal(attempt.status, 'cancelled');
  assert.equal(publishes.length, 0);
});

test('a disconnected broker during readiness never makes an unsent job unknown', async (t) => {
  const { service, broker, publishes, attempt } = await waitingRequest(t);
  const probe = service.probe;
  broker.ready = false;
  service.markBrokerUnavailable();
  await replyPing(service, probe.id);
  assert.equal(attempt.status, 'waiting_device');
  assert.equal(publishes.length, 0);
});

async function login(url) {
  const response = await fetch(`${url}/api/admin/login`, {
    method: 'POST',
    headers: { origin: ORIGIN, 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: ADMIN_PASSWORD }),
  });
  assert.equal(response.status, 200);
  return response.headers.get('set-cookie').split(';')[0];
}

async function getStatus(url, cookie) {
  const response = await fetch(`${url}/api/admin/status`, { headers: { cookie } });
  return { response, data: await response.json() };
}

test('admin device name is validated, persisted, editable and separate from UID', async (t) => {
  const { service, url } = await setup(t);
  const cookie = await login(url);
  const status = (await getStatus(url, cookie)).data;
  const headers = { origin: ORIGIN, cookie, 'x-csrf-token': status.csrfToken, 'content-type': 'application/json' };
  const save = (deviceUid, name) => fetch(`${url}/api/admin/device-name`, {
    method: 'POST', headers, body: JSON.stringify({ deviceUid, name }),
  });
  assert.equal((await save(DEVICE_UID, 'دستگاه دفتر')).status, 200);
  assert.equal((await getStatus(url, cookie)).data.testDevices[0].name, 'دستگاه دفتر');
  assert.equal(createAdminServer({ config: service.config }).state.deviceNames[DEVICE_UID], 'دستگاه دفتر');
  assert.equal((await save(DEVICE_UID, 'دستگاه خانه')).status, 200);
  assert.equal((await getStatus(url, cookie)).data.testDevices[0].name, 'دستگاه خانه');
  assert.equal((await save(DEVICE_UID, '<script>')).status, 400);
  assert.equal((await save('esp32-000000000000', 'غیرمجاز')).status, 400);
  assert.equal((await getStatus(url, cookie)).data.testDevices[0].uid, DEVICE_UID);
  assert.equal((await save(DEVICE_UID, '')).status, 200);
  assert.equal((await getStatus(url, cookie)).data.testDevices[0].name, '');
});

test('site device setting persists and a queued test keeps its own destination', async (t) => {
  const { service, url, publishes } = await setup(t);
  const cookie = await login(url);
  const { data: status } = await getStatus(url, cookie);
  const headers = { origin: ORIGIN, cookie, 'x-csrf-token': status.csrfToken, 'content-type': 'application/json' };
  const save = await fetch(`${url}/api/admin/site-device`, { method: 'POST', headers,
    body: JSON.stringify({ deviceUid: DEVICE_UID }) });
  assert.equal(save.status, 200);
  assert.equal((await getStatus(url, cookie)).data.siteDeviceUid, DEVICE_UID);
  const protectedDevice = await fetch(url+'/api/admin/handoff', {method:'POST',headers,
    body:JSON.stringify({deviceUid:DEVICE_UID, action:'issue'})});
  assert.equal(protectedDevice.status,409);
  assert.equal(createAdminServer({ config: service.config }).state.siteDeviceUid, DEVICE_UID);
  const requestId = randomUUID();
  const send = await fetch(`${url}/api/admin/test`, { method: 'POST', headers,
    body: JSON.stringify({ requestId, deviceUid: DEVICE_UID, to: '09123456789', message: 'آزمون', confirm: true }) });
  assert.equal(send.status, 202);
  assert.equal(publishes.find((item) => item.payload.type === 'sms.send').payload.to, '+989123456789');
  const conflict = await fetch(`${url}/api/admin/test`, { method: 'POST', headers,
    body: JSON.stringify({ requestId, deviceUid: DEVICE_UID, to: '09332926862', message: 'آزمون', confirm: true }) });
  assert.equal(conflict.status, 409);
  assert.equal(publishes.filter((item) => item.payload.type === 'sms.send').length, 1);
  assert.equal((await getStatus(url, cookie)).data.attempts.at(-1).destination, undefined);
});

test('admin test endpoint authenticates and creates distinct firmware-compatible attempts', async (t) => {
  const { service, url, publishes } = await setup(t);
  const unauthorized = await fetch(`${url}/api/admin/status`);
  assert.equal(unauthorized.status, 401);

  const cookie = await login(url);
  assert.match(cookie, /^smsrelay_admin=/);
  const { response: statusResponse, data: status } = await getStatus(url, cookie);
  assert.equal(statusResponse.status, 200);
  assert.equal(status.destination, '+989••••862');
  assert.equal(status.brokerConnected, true);
  assert.equal(status.deviceReachability, null);
  assert.equal(status.canSubmit, true);
  assert.equal(JSON.stringify(status).includes('never-return-this-secret'), false);
  const firstRequestId = randomUUID();
  const secondRequestId = randomUUID();

  const noCsrf = await fetch(`${url}/api/admin/test`, {
    method: 'POST',
    headers: { origin: ORIGIN, cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ requestId: firstRequestId, confirm: true, message: 'متن جدید' }),
  });
  assert.equal(noCsrf.status, 403);

  const unchecked = await fetch(`${url}/api/admin/test`, {
    method: 'POST',
    headers: { origin: ORIGIN, cookie, 'x-csrf-token': status.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ requestId: firstRequestId, confirm: false, message: 'متن جدید' }),
  });
  assert.equal(unchecked.status, 400);
  assert.equal(publishes.length, 0);

  const csrf = await fetch(`${url}/api/admin/test`, {
    method: 'POST',
    headers: { origin: ORIGIN, cookie, 'x-csrf-token': status.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ requestId: firstRequestId, message: 'متن جدید' }),
  });
  assert.equal(csrf.status, 400);
  assert.equal(publishes.length, 0);

  const submitted = await fetch(`${url}/api/admin/test`, {
    method: 'POST',
    headers: { origin: ORIGIN, cookie, 'x-csrf-token': status.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ requestId: firstRequestId, confirm: true, message: 'متن جدید' }),
  });
  assert.equal(submitted.status, 202);
  assert.equal(publishes.filter((item) => item.payload.type === 'sms.send').length, 1);
  const firstCommand = publishes.find((item) => item.payload.type === 'sms.send');
  assert.equal(firstCommand.topic, COMMAND_TOPIC);
  assert.equal(firstCommand.payload.type, 'sms.send');
  assert.equal(firstCommand.payload.version, 1);
  assert.equal(firstCommand.payload.to, '+989332926862');
  assert.equal(firstCommand.payload.text, 'متن جدید');
  assert.ok(firstCommand.payload.expires_at > Math.floor(Date.now() / 1000));

  const secondAttempt = await fetch(`${url}/api/admin/test`, {
    method: 'POST',
    headers: { origin: ORIGIN, cookie, 'x-csrf-token': status.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ requestId: secondRequestId, confirm: true, message: 'متن تازه' }),
  });
  assert.equal(secondAttempt.status, 202);
  assert.equal(publishes.filter((item) => item.payload.type === 'sms.send').length, 2);

  const { data: finalStatus } = await getStatus(url, cookie);
  assert.equal(finalStatus.canSubmit, true);
  assert.equal(finalStatus.attempts.length, 2);
  assert.equal(finalStatus.message, 'متن تازه');
  assert.equal(finalStatus.job.status, 'modem_accepted');
  assert.equal(finalStatus.job.receiptVerified, false);

  const restarted = createAdminServer({
    config: service.config,
    getMqttState: () => ({ ready: false, client: null }),
  });
  assert.equal(restarted.state.attempts.length, 2);
  assert.equal(restarted.state.attempts[1].status, 'modem_accepted');

  const duplicate = await fetch(`${url}/api/admin/test`, {
    method: 'POST',
    headers: { origin: ORIGIN, cookie, 'x-csrf-token': status.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ requestId: firstRequestId, confirm: true, message: 'متن جدید' }),
  });
  assert.equal(duplicate.status, 202);
  assert.equal((await duplicate.json()).idempotent, true);
  assert.equal(publishes.filter((item) => item.payload.type === 'sms.send').length, 2);
  const conflict = await fetch(`${url}/api/admin/test`, {
    method: 'POST',
    headers: { origin: ORIGIN, cookie, 'x-csrf-token': status.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ requestId: firstRequestId, message: 'متن متفاوت' }),
  });
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).error, 'REQUEST_ID_CONFLICT');
  assert.equal(publishes.filter((item) => item.payload.type === 'sms.send').length, 2);
});

test('admin test endpoint durably queues while broker is unavailable', async (t) => {
  const { service, url, publishes, broker } = await setup(t, false);
  const cookie = await login(url);
  const { data: status } = await getStatus(url, cookie);
  const response = await fetch(`${url}/api/admin/test`, {
    method: 'POST',
    headers: { origin: ORIGIN, cookie, 'x-csrf-token': status.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ requestId: randomUUID(), confirm: true, message: 'متن جدید' }),
  });
  assert.equal(response.status, 202);
  assert.equal((await response.json()).status, 'waiting_device');
  assert.equal(publishes.length, 0);
  assert.equal(service.timeout, null);
  assert.equal(JSON.parse(readFileSync(service.config.stateFile)).attempts[0].status, 'waiting_device');
  broker.ready = true;
  await service.pumpQueue();
  assert.equal(service.state.attempts[0].status, 'modem_accepted');
  assert.equal(publishes.filter((p) => p.payload.type === 'sms.send').length, 1);
});

test('admin login rejects a foreign Origin and bad credentials', async (t) => {
  const { url } = await setup(t);
  const foreignOrigin = await fetch(`${url}/api/admin/login`, {
    method: 'POST',
    headers: { origin: 'https://attacker.example', 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: ADMIN_PASSWORD }),
  });
  assert.equal(foreignOrigin.status, 403);

  const badPassword = await fetch(`${url}/api/admin/login`, {
    method: 'POST',
    headers: { origin: ORIGIN, 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'wrong' }),
  });
  assert.equal(badPassword.status, 401);
});

test('MQTT test client permits public WSS or the broker loopback WebSocket only', () => {
  const credentials = { username: 'panel', password: 'secret', clientId: 'test-client' };
  assert.doesNotThrow(() => new MqttWssClient({ uri: 'wss://mqtt.smsrelay.ir/mqtt', ...credentials }));
  assert.doesNotThrow(() => new MqttWssClient({ uri: 'ws://127.0.0.1:9001/mqtt', ...credentials }));
  assert.throws(() => new MqttWssClient({ uri: 'ws://192.168.1.2:9001/mqtt', ...credentials }));
  assert.throws(() => new MqttWssClient({ uri: 'ws://127.0.0.1:9002/mqtt', ...credentials }));
  assert.throws(() => new MqttWssClient({ uri: 'wss://mqtt.smsrelay.ir:1883/mqtt', ...credentials }));
});

test('only public assets are served and the private server source is not exposed', async (t) => {
  const { url } = await setup(t);
  const home = await fetch(`${url}/`);
  const adminPage = await fetch(`${url}/admin`);
  const adminScript = await fetch(`${url}/admin.js`);
  const privateSource = await fetch(`${url}/admin-server.mjs`);
  assert.equal(home.status, 200);
  assert.equal(adminPage.status, 200);
  assert.match(await adminPage.text(), /SMSRelay/);
  assert.equal(adminScript.status, 200);
  assert.equal(privateSource.status, 404);
});

test('public send page discovers the secure admin route without exposing test details', async (t) => {
  const { url, publishes } = await setup(t);
  const response = await fetch(`${url}/api/test-config`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    mode: 'admin-auth-required', adminPath: '/admin', sendAvailable: false,
  });
  assert.equal((await fetch(`${url}/api/test-sms`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"confirm":true}',
  })).status, 404);
  assert.equal(publishes.length, 0);
});

test('missing static asset returns 404 and the admin server remains alive', async (t) => {
  const { service, url } = await setup(t);
  service.config.webRoot = join(service.config.stateFile, 'missing');
  assert.equal((await fetch(`${url}/admin`)).status, 404);
  assert.equal((await fetch(`${url}/app.js`)).status, 404);
  assert.equal((await fetch(`${url}/api/admin/status`)).status, 401);
});

test('all admin page aliases get the same CSP', async (t) => {
  const { url } = await setup(t);
  for (const path of ['/admin', '/admin/', '/admin.html']) {
    const response = await fetch(`${url}${path}`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  }
});

test('malformed or inconsistent durable state fails closed', async (t) => {
  const { service } = await setup(t);
  for (const state of [
    { version: 1, used: true, job: null },
    { version: 1, used: false, job: { id: 'existing-job', status: 'queued' } },
    { version: 1, used: true, job: { id: 'bad-id', status: 'queued' } },
  ]) {
    writeFileSync(service.config.stateFile, JSON.stringify(state));
    assert.throws(() => createAdminServer({ config: service.config }), /STATE_FILE_INVALID/);
  }
});

test('legacy one-shot state migrates without discarding its outcome', async (t) => {
  const { service } = await setup(t);
  const legacy = {
    version: 1,
    used: true,
    job: {
      id: randomUUID(), status: 'outcome_unknown', destination: '+989••••862',
      message: 'متن قدیمی', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      receiptVerified: false,
    },
  };
  writeFileSync(service.config.stateFile, JSON.stringify(legacy));
  const migrated = createAdminServer({ config: service.config });
  assert.equal(migrated.state.version, 2);
  assert.equal(migrated.state.attempts.length, 1);
  assert.equal(migrated.state.attempts[0].status, 'outcome_unknown');
  assert.equal(JSON.parse(readFileSync(service.config.stateFile, 'utf8')).version, 2);
});

test('unknown outcome survives restart and resolves only from a matching valid device result', async (t) => {
  const { service, url, broker, publishes } = await setup(t);
  broker.client.publishQos1 = async (topic, payload) => {
    const decoded = JSON.parse(payload);
    if (decoded.type === 'device.ping') { await replyPing(service, decoded.command_id); return; }
    publishes.push({ topic, payload: decoded });
    if (decoded.type === 'sms.send') throw new Error('PUBACK_TIMEOUT');
  };
  const cookie = await login(url);
  const { data: status } = await getStatus(url, cookie);
  const requestId = randomUUID();
  const response = await fetch(`${url}/api/admin/test`, {
    method: 'POST',
    headers: { origin: ORIGIN, cookie, 'x-csrf-token': status.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ requestId, confirm: true, message: 'متن نامشخص' }),
  });
  assert.equal(response.status, 202);
  assert.equal((await response.json()).status, 'outcome_unknown');
  const restarted = createAdminServer({ config: service.config });
  assert.equal(restarted.state.attempts.length, 1);
  assert.equal(restarted.state.attempts[0].status, 'outcome_unknown');
  const event = {
    version: 1, type: 'sms.result', command_id: service.state.attempts[0].id,
    event_id: randomUUID(), receipt_verified: false,
  };
  for (const changes of [{ status: 'UNRECOGNIZED' }, { status: 'MODEM_ACCEPTED', receipt_verified: true },
    { status: 'MODEM_ACCEPTED', command_id: randomUUID() }]) {
    await service.handleDeviceMessage(RESULT_TOPIC, JSON.stringify({ ...event, ...changes }));
    assert.equal(service.state.attempts[0].status, 'outcome_unknown');
  }
  await service.handleDeviceMessage(RESULT_TOPIC, JSON.stringify({ ...event, status: 'MODEM_ACCEPTED' }));
  assert.equal(service.state.attempts[0].status, 'modem_accepted');
  assert.equal(service.state.attempts[0].receiptVerified, false);
  assert.ok(service.state.attempts[0].resultEventId);
  await service.handleDeviceMessage(RESULT_TOPIC, JSON.stringify({ ...event, event_id: randomUUID(), status: 'DUPLICATE_REFUSED' }));
  assert.equal(service.state.attempts[0].status, 'modem_accepted');
  const beforeDuplicate = publishes.length;
  await service.handleDeviceMessage(RESULT_TOPIC, JSON.stringify({ ...event, status: 'MODEM_ACCEPTED' }));
  assert.equal(publishes.length, beforeDuplicate + 1);
  assert.equal(publishes.at(-1).payload.type, 'sms.result.ack');
});

test('a new send after an unknown result requires the single checkbox acknowledgement and a distinct request id', async (t) => {
  const { service, url, broker, publishes } = await setup(t);
  broker.client.publishQos1 = async (topic, payload) => {
    const decoded = JSON.parse(payload);
    if (decoded.type === 'device.ping') { await replyPing(service, decoded.command_id); return; }
    publishes.push({ topic, payload: decoded });
    if (decoded.type === 'sms.send') throw new Error('PUBACK_TIMEOUT');
  };
  const cookie = await login(url);
  const { data: status } = await getStatus(url, cookie);
  const firstRequestId = randomUUID();
  const submit = (body) => fetch(`${url}/api/admin/test`, {
    method: 'POST',
    headers: { origin: ORIGIN, cookie, 'x-csrf-token': status.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const first = await submit({ requestId: firstRequestId, confirm: true, message: 'اولی' });
  assert.equal(first.status, 202);
  assert.equal((await first.json()).status, 'outcome_unknown');
  assert.equal(publishes.length, 1);

  const refused = await submit({ requestId: randomUUID(), confirm: true, message: 'تکرار ناخواسته' });
  assert.equal(refused.status, 400);
  assert.equal(publishes.length, 1);

  const secondRequestId = randomUUID();
  const second = await submit({ requestId: secondRequestId, confirm: true,
    acknowledgeUnknown: true, message: 'ارسال تازه' });
  assert.equal(second.status, 202);
  assert.equal((await second.json()).status, 'outcome_unknown');
  assert.equal(publishes.length, 2);
  assert.notEqual(publishes[0].payload.command_id, publishes[1].payload.command_id);
});

test('device-online events update presence only for the configured device topic', async (t) => {
  const { service, url } = await setup(t);
  const cookie = await login(url);
  const { data: status } = await getStatus(url, cookie);
  const event = { version: 1, type: 'device.online', event_id: randomUUID() };
  await service.handleDeviceMessage(DEVICE_TOPIC, JSON.stringify(event));
  const { data: online } = await getStatus(url, cookie);
  assert.equal(online.testDevices[0].reachability, 'online');
  assert.ok(online.testDevices[0].lastSeenAt);
  await service.handleDeviceMessage(`smsrelay/v1/devices/esp32-other-device/events/device`, JSON.stringify(event));
  assert.equal(service.state.deviceLastSeenAt, online.testDevices[0].lastSeenAt);
  assert.equal(status.deviceReachability, null);
});

test('multi-device admin testing isolates presence, PONGs, SMS topics, and history by allowlisted UID', async (t) => {
  const { service, url, publishes } = await setup(t, true, [SECOND_DEVICE_UID]);
  const cookie = await login(url);
  const { data: before } = await getStatus(url, cookie);
  assert.deepEqual(before.testDevices.map((device) => device.uid), [SECOND_DEVICE_UID]);
  assert.equal(before.selectedDeviceUid, '');

  await service.handleDeviceMessage(deviceTopic(DEVICE_UID), JSON.stringify({
    version: 1, type: 'device.online', event_id: randomUUID(),
  }));
  await service.handleDeviceMessage(deviceTopic(SECOND_DEVICE_UID), JSON.stringify({
    version: 1, type: 'device.online', event_id: randomUUID(),
  }));
  const { data: online } = await getStatus(url, cookie);
  assert.equal(online.testDevices[0].reachability, 'online');
  assert.equal(online.testDevices[0].uid, SECOND_DEVICE_UID);

  const body = { requestId: randomUUID(), confirm: true, deviceUid: SECOND_DEVICE_UID,
    message: 'آزمون دستگاه پیش از واگذاری' };
  const response = await fetch(`${url}/api/admin/test`, {
    method: 'POST',
    headers: { origin: ORIGIN, cookie, 'x-csrf-token': online.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  assert.equal(response.status, 202);
  assert.equal((await response.json()).status, 'modem_accepted');
  const sms = publishes.find((item) => item.payload.type === 'sms.send');
  assert.equal(sms.topic, commandTopic(SECOND_DEVICE_UID));
  assert.equal(service.state.attempts[0].deviceUid, SECOND_DEVICE_UID);
  const { data: after } = await getStatus(url, cookie);
  assert.equal(after.attempts[0].deviceUid, SECOND_DEVICE_UID);
  assert.equal(after.job.deviceUid, SECOND_DEVICE_UID);

  const refused = await fetch(`${url}/api/admin/test`, {
    method: 'POST',
    headers: { origin: ORIGIN, cookie, 'x-csrf-token': after.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ ...body, requestId: randomUUID(), deviceUid: DEVICE_UID }),
  });
  assert.equal(refused.status, 400);
  assert.equal((await refused.json()).error, 'TEST_DEVICE_NOT_CONFIGURED');
  assert.equal(publishes.filter((item) => item.payload.type === 'sms.send').length, 1);
});

test('an empty factory-test allowlist exposes no device and refuses SMS commands', async (t) => {
  const { service, url, publishes } = await setup(t, true, []);
  const cookie = await login(url);
  const { data: status } = await getStatus(url, cookie);
  assert.deepEqual(status.testDevices, []);
  assert.equal(status.deviceUid, '');
  const response = await fetch(`${url}/api/admin/test`, {
    method: 'POST',
    headers: { origin: ORIGIN, cookie, 'x-csrf-token': status.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ requestId: randomUUID(), confirm: true, deviceUid: DEVICE_UID, message: 'تست' }),
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, 'TEST_DEVICE_NOT_CONFIGURED');
  assert.equal(publishes.filter((item) => item.payload.type === 'sms.send').length, 0);
});

test('a late duplicate from a prior attempt cannot cancel the active attempt timeout', async (t) => {
  const { service } = await setup(t);
  const now = new Date().toISOString();
  const priorId = randomUUID();
  const priorRequestId = randomUUID();
  const priorEventId = randomUUID();
  const activeId = randomUUID();
  service.state.attempts = [
    { id: priorId, requestId: priorRequestId, status: 'modem_accepted', destination: '+989••••862',
      message: 'قبلی', createdAt: now, updatedAt: now, receiptVerified: false,
      resultEventId: priorEventId, resultStatus: 'MODEM_ACCEPTED' },
    { id: activeId, requestId: randomUUID(), status: 'broker_accepted', destination: '+989••••862',
      message: 'جاری', createdAt: now, updatedAt: now, receiptVerified: false, resultEventId: null },
  ];
  const activeTimeout = setTimeout(() => {}, 60_000);
  activeTimeout.unref();
  service.timeout = activeTimeout;
  service.timeoutAttemptId = activeId;
  await service.handleDeviceMessage(RESULT_TOPIC, JSON.stringify({
    version: 1, type: 'sms.result', command_id: priorId, event_id: priorEventId,
    status: 'MODEM_ACCEPTED', receipt_verified: false,
  }));
  assert.equal(service.timeout, activeTimeout);
  assert.equal(service.timeoutAttemptId, activeId);
});

test('records an explicit modem rejection without converting it to delivery success', async (t) => {
  const { service } = await setup(t);
  const commandId = randomUUID();
  const now = new Date().toISOString();
  service.state.attempts.push({ id: commandId, requestId: randomUUID(), status: 'outcome_unknown',
    destination: '+989••••862', message: 'تست', createdAt: now, updatedAt: now,
    receiptVerified: false, resultEventId: null });
  await service.handleDeviceMessage(RESULT_TOPIC, JSON.stringify({
    version: 1, type: 'sms.result', command_id: commandId, event_id: randomUUID(),
    status: 'MODEM_REJECTED', receipt_verified: false,
  }));
  assert.equal(service.state.attempts[0].status, 'modem_rejected');
  assert.equal(service.state.attempts[0].receiptVerified, false);
});

test('modem failure evidence survives restart and is returned without resubmitting the SMS', async (t) => {
  const { service, url, publishes } = await setup(t);
  const now = new Date().toISOString();
  const commandId = randomUUID();
  service.state.attempts.push({ id: commandId, requestId: randomUUID(), status: 'broker_accepted',
    destination: '+989••••862', message: 'تست', createdAt: now, updatedAt: now,
    receiptVerified: false, resultEventId: null });
  const event = { version: 1, type: 'sms.result', command_id: commandId, event_id: randomUUID(),
    status: 'OUTCOME_UNKNOWN', error_code: 'MODEM_TIMEOUT_NO_CMGS', receipt_verified: false };
  await service.handleDeviceMessage(RESULT_TOPIC, JSON.stringify(event));
  await service.handleDeviceMessage(RESULT_TOPIC, JSON.stringify(event));
  const cookie = await login(url);
  const { data: status } = await getStatus(url, cookie);
  assert.equal(status.job.resultErrorCode, 'MODEM_TIMEOUT_NO_CMGS');
  assert.equal(status.attempts.at(-1).resultErrorCode, 'MODEM_TIMEOUT_NO_CMGS');
  assert.equal(status.job.status, 'outcome_unknown');
  const restarted = createAdminServer({ config: service.config });
  assert.equal(restarted.state.attempts[0].resultErrorCode, 'MODEM_TIMEOUT_NO_CMGS');
  assert.equal(restarted.state.attempts[0].status, 'outcome_unknown');
  assert.equal(publishes.filter((p) => p.payload.type === 'sms.send').length, 0);
});
