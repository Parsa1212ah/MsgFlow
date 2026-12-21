import { existsSync, mkdirSync, openSync, readFileSync, renameSync, closeSync, fsyncSync, writeFileSync, chmodSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { connect as connectSocket } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash, pbkdf2Sync, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { MqttWssClient } from './mqtt-wss-client.mjs';
import { DEFAULT_OTP_TEMPLATE, validOtpTemplate } from './otp-message.mjs';
import { otpMinutes, validOtpMinutes, validOtpDeadline } from './otp-policy.mjs';

const PASSWORD_ITERATIONS = 600_000;
const MAX_BODY_BYTES = 4096;
const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 5;
const JOB_TIMEOUT_MS = 120_000;
const DEVICE_ONLINE_WINDOW_MS = 90_000;
const QUEUE_TTL_MS = 24 * 60 * 60 * 1000;
const PROBE_TIMEOUT_MS = 15_000;
const MAX_SMS_MESSAGE_BYTES = 512;
const MAX_UNRESOLVED_ATTEMPTS = 32;
const MAX_ATTEMPT_HISTORY = 10_000;
const MAX_DEVICE_MANAGER_RESPONSE_BYTES = 4096;
const FACTORY_DEVICE_UID = /^esp32-[0-9a-f]{12}$/;
const CUSTOMER_API_ORIGIN = process.env.SMSRELAY_CUSTOMER_API_ORIGIN || 'http://127.0.0.1:8110';
const CUSTOMER_API_MAX_BODY_BYTES = 32 * 1024;
// Legacy `queued` means publication may have begun. Never replay it on restart.
const DISPATCHED_STATUSES = new Set(['queued', 'broker_accepted']);
const ACTIVE_STATUSES = new Set(['waiting_device', ...DISPATCHED_STATUSES]);
const DEVICE_STATUSES = new Map([
  ['MODEM_ACCEPTED', 'modem_accepted'],
  ['MODEM_REJECTED', 'modem_rejected'],
  ['OUTCOME_UNKNOWN', 'outcome_unknown'],
  ['NOT_SUBMITTED', 'not_submitted'],
  ['DUPLICATE_REFUSED', 'duplicate_refused'],
]);
const STORED_STATUSES = new Set([...ACTIVE_STATUSES, ...DEVICE_STATUSES.values(), 'device_error', 'expired', 'cancelled']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DEVICE_UID = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/;
const STATIC_FILES = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/app.html', ['app.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/altcha.min.js', ['altcha.min.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/admin', ['admin.html', 'text/html; charset=utf-8']],
  ['/admin/', ['admin.html', 'text/html; charset=utf-8']],
  ['/admin.html', ['admin.html', 'text/html; charset=utf-8']],
  ['/admin.js', ['admin.js', 'text/javascript; charset=utf-8']],
  ['/admin.css', ['admin.css', 'text/css; charset=utf-8']],
]);

function required(env, key) {
  const value = env[key];
  if (typeof value !== 'string' || value.length === 0) throw new Error(`CONFIG_REQUIRED_${key}`);
  return value;
}

export function validateSmsMessage(message) {
  if (typeof message !== 'string' || message.trim().length === 0) {
    throw new Error('INVALID_SMS_MESSAGE');
  }
  if (message.includes('\u0000')) throw new Error('SMS_MESSAGE_INVALID_CONTROL');
  if (Buffer.byteLength(message, 'utf8') > MAX_SMS_MESSAGE_BYTES) {
    throw new Error('SMS_MESSAGE_TOO_LARGE');
  }
  // The ESP32 PDU encoder accepts UTF-8 characters in the BMP only.
  for (const character of message) {
    if (character.codePointAt(0) > 0xFFFF) throw new Error('SMS_MESSAGE_UNSUPPORTED_CHARACTER');
  }
  return message;
}

export function normalizeTestDestination(value) {
  if (typeof value !== 'string') return null;
  const digits = value.trim().replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
  if (/^09\d{9}$/.test(digits)) return `+98${digits.slice(1)}`;
  if (/^989\d{9}$/.test(digits)) return `+${digits}`;
  if (/^\+989\d{9}$/.test(digits)) return digits;
  if (/^00989\d{9}$/.test(digits)) return `+${digits.slice(2)}`;
  return null;
}

function decodeFixedBase64(value, bytes, key) {
  const decoded = Buffer.from(value, 'base64');
  if (decoded.length !== bytes || decoded.toString('base64') !== value) {
    throw new Error(`CONFIG_INVALID_${key}`);
  }
  return decoded;
}

export function makePasswordHash(password, salt = randomBytes(16)) {
  if (typeof password !== 'string' || password.length < 20 || password.length > 256) {
    throw new Error('ADMIN_PASSWORD_LENGTH_INVALID');
  }
  return {
    salt: Buffer.from(salt).toString('base64'),
    hash: pbkdf2Sync(password, salt, PASSWORD_ITERATIONS, 32, 'sha256').toString('base64'),
  };
}

export function configFromEnv(env = process.env) {
  const publicOrigin = required(env, 'SMSRELAY_PUBLIC_ORIGIN');
  let origin;
  try { origin = new URL(publicOrigin); } catch { throw new Error('CONFIG_INVALID_SMSRELAY_PUBLIC_ORIGIN'); }
  if (origin.protocol !== 'https:' || origin.origin !== publicOrigin) {
    throw new Error('CONFIG_INVALID_SMSRELAY_PUBLIC_ORIGIN');
  }

  const mqttUri = required(env, 'SMSRELAY_MQTT_URI');
  const mqttUser = required(env, 'SMSRELAY_MQTT_USER');
  const mqttPassword = required(env, 'SMSRELAY_MQTT_PASSWORD');
  const destination = required(env, 'SMSRELAY_TEST_DESTINATION');
  const message = required(env, 'SMSRELAY_TEST_MESSAGE');
  const deviceUid = required(env, 'SMSRELAY_TEST_DEVICE_UID');
  if (!/^\+989\d{9}$/.test(destination)) throw new Error('CONFIG_INVALID_SMSRELAY_TEST_DESTINATION');
  if (!DEVICE_UID.test(deviceUid) || deviceUid.includes('+') || deviceUid.includes('/')) {
    throw new Error('CONFIG_INVALID_SMSRELAY_TEST_DEVICE_UID');
  }
  if (Object.hasOwn(env, 'SMSRELAY_TEST_DEVICE_UIDS') &&
      typeof env.SMSRELAY_TEST_DEVICE_UIDS !== 'string') {
    throw new Error('CONFIG_INVALID_SMSRELAY_TEST_DEVICE_UIDS');
  }
  // When present, the test list is authoritative, including an explicit empty
  // value. This lets a customer-owned prototype leave the factory-test ACL.
  const testDeviceUids = Object.hasOwn(env, 'SMSRELAY_TEST_DEVICE_UIDS')
    ? [...new Set(env.SMSRELAY_TEST_DEVICE_UIDS.split(',').map((uid) => uid.trim()).filter(Boolean))]
    : [deviceUid];
  if (testDeviceUids.length > 32 || testDeviceUids.some((uid) =>
    !DEVICE_UID.test(uid) || uid.includes('+') || uid.includes('/'))) {
    throw new Error('CONFIG_INVALID_SMSRELAY_TEST_DEVICE_UIDS');
  }
  const customerTestDeviceUids = (env.SMSRELAY_ADMIN_CUSTOMER_TEST_BINDINGS || '').split(',')
    .filter(Boolean).map((entry) => {
      const [uid, organization, extra] = entry.split('=');
      if (!FACTORY_DEVICE_UID.test(uid) || !UUID.test(organization || '') || extra !== undefined ||
          !testDeviceUids.includes(uid)) throw new Error('CONFIG_INVALID_CUSTOMER_TEST_BINDINGS');
      return uid;
    });
  if (new Set(customerTestDeviceUids).size !== customerTestDeviceUids.length) {
    throw new Error('CONFIG_INVALID_CUSTOMER_TEST_BINDINGS');
  }
  try { validateSmsMessage(message); }
  catch { throw new Error('CONFIG_INVALID_SMSRELAY_TEST_MESSAGE'); }

  const passwordSalt = decodeFixedBase64(required(env, 'SMSRELAY_ADMIN_PASSWORD_SALT'), 16,
    'SMSRELAY_ADMIN_PASSWORD_SALT');
  const passwordHash = decodeFixedBase64(required(env, 'SMSRELAY_ADMIN_PASSWORD_HASH'), 32,
    'SMSRELAY_ADMIN_PASSWORD_HASH');
  const port = Number(env.SMSRELAY_ADMIN_PORT || '8102');
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('CONFIG_INVALID_SMSRELAY_ADMIN_PORT');
  const bind = env.SMSRELAY_ADMIN_BIND || '127.0.0.1';
  if (bind !== '127.0.0.1') throw new Error('CONFIG_INVALID_SMSRELAY_ADMIN_BIND');

  return {
    adminUser: required(env, 'SMSRELAY_ADMIN_USER'),
    passwordSalt,
    passwordHash,
    publicOrigin,
    mqttUri,
    mqttUser,
    mqttPassword,
    deviceUid,
    testDeviceUids,
    customerTestDeviceUids,
    deviceManagerSocket: env.SMSRELAY_DEVICE_MANAGER_SOCKET || '/run/smsrelay-admin-device-manager.sock',
    destination,
    message,
    webRoot: resolve(required(env, 'SMSRELAY_WEB_ROOT')),
    stateFile: resolve(required(env, 'SMSRELAY_STATE_FILE')),
    port,
    bind,
  };
}

function json(response, status, value) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  response.end(JSON.stringify(value));
}

function readJson(request) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) tooLarge = true;
      else if (!tooLarge) chunks.push(chunk);
    });
    request.on('end', () => {
      if (tooLarge) return reject(new Error('BODY_TOO_LARGE'));
      try { resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new Error('INVALID_JSON')); }
    });
    request.on('error', reject);
  });
}

async function handoff(input, endpoint = 'handoff') {
  const token = process.env.SMSRELAY_SITE_OTP_TOKEN;
  if (!token || !/^http:\/\/127\.0\.0\.1:\d+$/.test(CUSTOMER_API_ORIGIN)) throw new Error('HANDOFF_UNAVAILABLE');
  const response = await fetch(CUSTOMER_API_ORIGIN+'/api/internal/'+endpoint, {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(4000),
    headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(input)
  });
  if (!response.ok) throw Object.assign(new Error('HANDOFF_UNAVAILABLE'), {status:response.status});
  return response.json();
}

async function proxyCustomerApi(request, response, url) {
  const method = request.method || 'GET';
  let requestBody;
  if (method !== 'GET' && method !== 'HEAD') {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > CUSTOMER_API_MAX_BODY_BYTES) {
        json(response, 413, { error: 'BODY_TOO_LARGE' });
        return;
      }
      chunks.push(chunk);
    }
    requestBody = Buffer.concat(chunks);
  }
  const headers = {};
  for (const name of ['accept', 'authorization', 'content-type', 'cookie', 'origin', 'user-agent']) {
    if (request.headers[name]) headers[name] = request.headers[name];
  }
  let upstream;
  try {
    upstream = await fetch(`${CUSTOMER_API_ORIGIN}${url.pathname}${url.search}`, {
      method,
      headers,
      body: requestBody,
    });
  } catch {
    json(response, 502, { error: 'CUSTOMER_API_UNAVAILABLE' });
    return;
  }
  const responseHeaders = {};
  for (const [name, value] of upstream.headers) {
    if (name !== 'set-cookie' && name !== 'connection' && name !== 'transfer-encoding') responseHeaders[name] = value;
  }
  const setCookies = typeof upstream.headers.getSetCookie === 'function'
    ? upstream.headers.getSetCookie() : (upstream.headers.get('set-cookie') ? [upstream.headers.get('set-cookie')] : []);
  if (setCookies.length) responseHeaders['set-cookie'] = setCookies;
  response.writeHead(upstream.status, responseHeaders);
  response.end(Buffer.from(await upstream.arrayBuffer()));
}

function initialState() {
  return { version: 2, attempts: [], deviceLastSeenAt: null, deviceLastSeenAtByUid: {}, siteDeviceUid: '', deviceNames: {} };
}

function validDeviceName(name) {
  return typeof name === 'string' && name.trim() === name && name.length >= 1 &&
    [...name].length <= 48 && !/[\u0000-\u001f\u007f<>]/u.test(name);
}

function persistState(path, state) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.${process.pid}.${randomUUID()}.tmp`;
  const fd = openSync(temporary, 'w', 0o600);
  try {
    writeFileSync(fd, JSON.stringify(state));
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(temporary, path);
  chmodSync(path, 0o600);
}

function readState(path) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  if (!existsSync(path)) return initialState();
  let state;
  try { state = JSON.parse(readFileSync(path, 'utf8')); }
  catch { throw new Error('STATE_FILE_INVALID'); }
  let legacyMessageValid = false;
  if (typeof state?.job?.message === 'string') {
    try { validateSmsMessage(state.job.message); legacyMessageValid = true; } catch { /* fail closed below */ }
  }
  const legacyJobValid = state?.used === true && state.job && UUID.test(state.job.id) &&
    STORED_STATUSES.has(state.job.status) && Number.isFinite(Date.parse(state.job.createdAt)) &&
    Number.isFinite(Date.parse(state.job.updatedAt)) && typeof state.job.destination === 'string' && legacyMessageValid;
  if (state?.version === 1 && typeof state.used === 'boolean' &&
      ((!state.used && state.job === null) || legacyJobValid)) {
    const attempts = state.used ? [{
      ...state.job,
      requestId: randomUUID(),
      destination: typeof state.job.destination === 'string' ? state.job.destination : '',
      message: typeof state.job.message === 'string' ? state.job.message : '',
      receiptVerified: false,
      resultEventId: null,
    }] : [];
    const migrated = { version: 2, attempts, deviceLastSeenAt: null };
    persistState(path, migrated);
    return migrated;
  }
  if (state?.version !== 2 || !Array.isArray(state.attempts) ||
      state.attempts.length > MAX_ATTEMPT_HISTORY ||
      !(state.siteDeviceUid === undefined || state.siteDeviceUid === '' ||
        (typeof state.siteDeviceUid === 'string' && FACTORY_DEVICE_UID.test(state.siteDeviceUid))) ||
      !(state.deviceNames === undefined || (state.deviceNames &&
        typeof state.deviceNames === 'object' && !Array.isArray(state.deviceNames) &&
        Object.keys(state.deviceNames).length <= 32 &&
        Object.entries(state.deviceNames).every(([uid, name]) => FACTORY_DEVICE_UID.test(uid) && validDeviceName(name)))) ||
      !(state.deviceLastSeenAt === null || Number.isFinite(Date.parse(state.deviceLastSeenAt))) ||
      !(state.deviceLastSeenAtByUid === undefined || (state.deviceLastSeenAtByUid &&
        typeof state.deviceLastSeenAtByUid === 'object' && !Array.isArray(state.deviceLastSeenAtByUid) &&
        Object.entries(state.deviceLastSeenAtByUid).every(([uid, seenAt]) =>
          DEVICE_UID.test(uid) && Number.isFinite(Date.parse(seenAt)))))) {
    throw new Error('STATE_FILE_INVALID');
  }
  const ids = new Set();
  const requestIds = new Set();
  for (const attempt of state.attempts) {
    if (!attempt || !UUID.test(attempt.id) || !UUID.test(attempt.requestId) ||
        ids.has(attempt.id) || requestIds.has(attempt.requestId) ||
        !STORED_STATUSES.has(attempt.status) ||
        !(attempt.deviceUid === undefined || DEVICE_UID.test(attempt.deviceUid)) ||
        typeof attempt.destination !== 'string' || typeof attempt.message !== 'string' ||
        !Number.isFinite(Date.parse(attempt.createdAt)) || !Number.isFinite(Date.parse(attempt.updatedAt)) ||
        attempt.receiptVerified !== false ||
        !(attempt.resultEventId === null || UUID.test(attempt.resultEventId)) ||
        !(attempt.resultStatus === undefined || DEVICE_STATUSES.has(attempt.resultStatus)) ||
        !(attempt.resultErrorCode === undefined || attempt.resultErrorCode === null ||
          (typeof attempt.resultErrorCode === 'string' && /^[A-Z0-9_-]{1,48}$/.test(attempt.resultErrorCode))) ||
        (attempt.resultEventId !== null && attempt.resultEventId !== undefined &&
          !DEVICE_STATUSES.has(attempt.resultStatus)) ||
        (attempt.status === 'waiting_device' &&
          (!Number.isFinite(Date.parse(attempt.queueExpiresAt)) ||
           !/^[a-f0-9]{64}$/.test(attempt.targetHash || '') || attempt.resultEventId !== null))) {
      throw new Error('STATE_FILE_INVALID');
    }
    if (!(attempt.siteOtp === true && attempt.message === '')) {
      try { validateSmsMessage(attempt.message); } catch { throw new Error('STATE_FILE_INVALID'); }
    }
    ids.add(attempt.id);
    requestIds.add(attempt.requestId);
  }
  return state;
}

function commandTopic(deviceUid) {
  return `smsrelay/v1/devices/${deviceUid}/commands`;
}

function messageEventTopic(deviceUid) {
  return `smsrelay/v1/devices/${deviceUid}/events/message`;
}

function deviceEventTopic(deviceUid) {
  return `smsrelay/v1/devices/${deviceUid}/events/device`;
}

function currentJob(state) {
  return state.attempts.findLast((attempt) => !attempt.siteOtp) || null;
}

function unresolvedAttempts(state) {
  return state.attempts.filter((attempt) =>
    !attempt.siteOtp && attempt.status === 'outcome_unknown' && attempt.resultEventId === null);
}

function equalText(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && timingSafeEqual(a, b);
}

function requestDeviceManager(socketPath, payload) {
  return new Promise((resolveManager, rejectManager) => {
    const client = connectSocket(socketPath);
    let response = '';
    const timeout = setTimeout(() => {
      client.destroy();
      rejectManager(new Error('DEVICE_MANAGER_UNAVAILABLE'));
    }, 15000);
    const fail = () => {
      clearTimeout(timeout);
      rejectManager(new Error('DEVICE_MANAGER_UNAVAILABLE'));
    };
    client.once('error', fail);
    client.once('connect', () => client.write(`${JSON.stringify(payload)}\n`));
    client.on('data', (chunk) => {
      response += chunk.toString('utf8');
      if (Buffer.byteLength(response) > MAX_DEVICE_MANAGER_RESPONSE_BYTES) {
        client.destroy();
        fail();
        return;
      }
      const newline = response.indexOf('\n');
      if (newline < 0) return;
      clearTimeout(timeout);
      client.end();
      try { resolveManager(JSON.parse(response.slice(0, newline))); }
      catch { rejectManager(new Error('DEVICE_MANAGER_RESPONSE_INVALID')); }
    });
    client.once('end', () => {
      if (!response.includes('\n')) fail();
    });
  });
}

function maskPhone(phone) {
  return `${phone.slice(0, 4)}••••${phone.slice(-3)}`;
}

function cookieValue(request, name) {
  const header = request.headers.cookie || '';
  for (const part of header.split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=');
  }
  return null;
}

function forwardedAddress(request) {
  const peer = request.socket.remoteAddress || '';
  const fromProxy = peer === '127.0.0.1' || peer === '::1' || peer.startsWith('::ffff:127.');
  const forwarded = request.headers['x-forwarded-for'];
  if (fromProxy && typeof forwarded === 'string') {
    const value = forwarded.split(',')[0].trim();
    if (value.length > 0 && value.length < 64) return value;
  }
  return peer || 'unknown';
}

function staticHeaders(response, isAdmin = false) {
  response.setHeader('x-content-type-options', 'nosniff');
  response.setHeader('x-frame-options', 'DENY');
  response.setHeader('referrer-policy', 'no-referrer');
  response.setHeader('strict-transport-security', 'max-age=31536000');
  if (isAdmin) {
    response.setHeader('cache-control', 'no-store');
    response.setHeader('content-security-policy',
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  }
}

async function serveAsset(request, response, webRoot, asset) {
  let contents;
  try { contents = await readFile(resolve(webRoot, asset[0])); }
  catch { json(response, 404, { error: 'ASSET_NOT_FOUND' }); return; }
  staticHeaders(response, asset[0].startsWith('admin'));
  response.writeHead(200, { 'content-type': asset[1], 'cache-control': 'no-store' });
  response.end(request.method === 'HEAD' ? undefined : contents);
}

export class SmsRelayAdminService {
  constructor({
    config,
    getMqttState = () => ({ ready: false, client: null }),
    manageFactoryDevice = null,
    reconfigureBroker = async () => {},
  }) {
    this.config = { ...config, testDeviceUids: config.testDeviceUids || [config.deviceUid] };
    this.getMqttState = getMqttState;
    this.manageFactoryDevice = manageFactoryDevice;
    this.reconfigureBroker = reconfigureBroker;
    this.deviceManagementBusy = false;
    this.state = readState(config.stateFile);
    this.state.deviceLastSeenAtByUid ||= {};
    if (this.state.deviceLastSeenAt && !this.state.deviceLastSeenAtByUid[config.deviceUid]) {
      this.state.deviceLastSeenAtByUid[config.deviceUid] = this.state.deviceLastSeenAt;
    }
    for (const attempt of this.state.attempts) attempt.deviceUid ||= config.deviceUid;
    this.sessions = new Map();
    this.loginFailures = new Map();
    this.timeout = null;
    this.timeoutAttemptId = null;
    this.probe = null;
    let recoveredActiveAttempt = false;
    for (const attempt of this.state.attempts) {
      if (DISPATCHED_STATUSES.has(attempt.status)) {
        attempt.status = 'outcome_unknown';
        attempt.updatedAt = new Date().toISOString();
        recoveredActiveAttempt = true;
      }
    }
    if (recoveredActiveAttempt) {
      persistState(config.stateFile, this.state);
    }
    this.server = createServer((request, response) => {
      staticHeaders(response);
      void this.handle(request, response).catch(() => {
        if (!response.headersSent) json(response, 500, { error: 'INTERNAL_ERROR' });
        else response.destroy();
      });
    });
  }

  save() {
    persistState(this.config.stateFile, this.state);
  }

  targetHash(deviceUid, destination = this.config.destination) {
    return createHash('sha256').update(`${deviceUid}\n${destination}`).digest('hex');
  }

  expireWaiting(attempt) {
    if (attempt.status !== 'waiting_device') return true;
    const expired = Date.parse(attempt.queueExpiresAt) <= Date.now();
    const destination = /^\+989\d{9}$/.test(attempt.destination) ? attempt.destination : this.config.destination;
    const changedTarget = attempt.targetHash !== this.targetHash(attempt.deviceUid || this.config.deviceUid, destination) ||
      !this.config.testDeviceUids.includes(attempt.deviceUid || this.config.deviceUid);
    if (!expired && !changedTarget) return false;
    attempt.status = expired ? 'expired' : 'cancelled';
    attempt.updatedAt = new Date().toISOString();
    this.probe = null;
    this.save();
    return true;
  }

  async pumpQueue() {
    const now = Date.now();
    let changed = false;
    for (const item of this.state.attempts) {
      if (item.siteOtp && DISPATCHED_STATUSES.has(item.status) &&
          now >= Math.min(item.deadlineMs ?? Infinity, Date.parse(item.createdAt) + JOB_TIMEOUT_MS)) {
        item.status = 'outcome_unknown';
        item.updatedAt = new Date(now).toISOString();
        changed = true;
      }
    }
    if (this.state.attempts.length >= MAX_ATTEMPT_HISTORY - 100) {
      const archive = this.state.attempts.filter(item =>
        !ACTIVE_STATUSES.has(item.status) && item.status !== 'outcome_unknown' &&
        Date.parse(item.updatedAt) < now - 86400000).slice(0, 2500);
      if (archive.length) {
        persistState(this.config.stateFile + '.' + randomUUID() + '.archive', { version:2, attempts:archive });
        const archived = new Set(archive);
        this.state.attempts = this.state.attempts.filter(item => !archived.has(item));
        changed = true;
      }
    }
    if (changed) this.save();
    const attempt = this.state.attempts.find((item) => item.status === 'waiting_device');
    if (!attempt || this.expireWaiting(attempt)) return;
    const deviceUid = attempt.deviceUid || this.config.deviceUid;
    const mqtt = this.getMqttState();
    if (!mqtt.ready || !mqtt.client) return;
    if (this.probe && this.probe.deadline > Date.now() && this.probe.client === mqtt.client) return;
    // A recent heartbeat can be stale immediately after a power cut. Only a
    // fresh, correlated PONG can release this never-dispatched SMS.
    const probe = { id: randomUUID(), attemptId: attempt.id, deviceUid,
      deadline: Date.now() + PROBE_TIMEOUT_MS, client: mqtt.client };
    this.probe = probe;
    try {
      await mqtt.client.publishQos1(commandTopic(deviceUid), JSON.stringify({
        version: 1, type: 'device.ping', command_id: probe.id,
        expires_at: Math.ceil(probe.deadline / 1000),
      }));
    } catch {
      // Only a harmless readiness probe was attempted. Keep the durable SMS
      // waiting; the next tick may issue a new probe after this one's deadline.
    }
  }

  async dispatchWaiting(probe) {
    const attempt = this.state.attempts.find((item) => item.id === probe.attemptId);
    if (!attempt || this.expireWaiting(attempt)) return;
    const deviceUid = attempt.deviceUid || this.config.deviceUid;
    if (probe.deviceUid !== deviceUid || !this.config.testDeviceUids.includes(deviceUid)) return;
    if (!this.manageFactoryDevice) return;
    let authorization;
    try { authorization = await this.manageFactoryDevice({ action: 'authorize', deviceUid }); }
    catch { return; }
    if (!authorization?.ok) {
      if (authorization?.error === 'DEVICE_AUTHORIZATION_CHANGED' && attempt.status === 'waiting_device') {
        attempt.status = 'not_submitted';
        attempt.resultErrorCode = 'DEVICE_AUTHORIZATION_CHANGED';
        attempt.updatedAt = new Date().toISOString();
        this.save();
      }
      return;
    }
    if (this.expireWaiting(attempt) || !this.config.testDeviceUids.includes(deviceUid)) return;
    const mqtt = this.getMqttState();
    if (!mqtt.ready || mqtt.client !== probe.client || probe.deadline <= Date.now()) return;
    // Persist the uncertainty boundary BEFORE publication. A crash or lost
    // PUBACK from here must never return this command to the offline queue.
    attempt.status = 'queued';
    attempt.updatedAt = new Date().toISOString();
    try { this.save(); }
    catch (error) { attempt.status = 'waiting_device'; throw error; }
    this.timeoutAttemptId = attempt.id;
    clearTimeout(this.timeout);
    this.timeout = setTimeout(() => {
      if (DISPATCHED_STATUSES.has(attempt.status)) {
        attempt.status = 'outcome_unknown';
        attempt.updatedAt = new Date().toISOString();
        try { this.save(); }
        catch { console.error('[smsrelay-admin] state_write=failed automatic_retry=false'); }
      }
      if (this.timeoutAttemptId === attempt.id) {
        this.timeout = null;
        this.timeoutAttemptId = null;
      }
    }, JOB_TIMEOUT_MS);
    this.timeout.unref();
    try {
      await mqtt.client.publishQos1(commandTopic(deviceUid), JSON.stringify({
        version: 1, command_id: attempt.id, type: 'sms.send',
        to: /^\+989\d{9}$/.test(attempt.destination) ? attempt.destination : this.config.destination,
        text: attempt.message,
        expires_at: Math.floor(Date.now() / 1000) + 240,
      }));
      if (attempt.status === 'queued') {
        attempt.status = 'broker_accepted';
        attempt.updatedAt = new Date().toISOString();
        this.save();
      }
    } catch {
      if (DISPATCHED_STATUSES.has(attempt.status)) {
        attempt.status = 'outcome_unknown';
        attempt.updatedAt = new Date().toISOString();
        this.save();
      }
    }
  }

  sameOrigin(request) {
    if (typeof request.headers.origin !== 'string') return false;
    try { return new URL(request.headers.origin).origin === this.config.publicOrigin; }
    catch { return false; }
  }

  sessionFor(request) {
    const token = cookieValue(request, 'smsrelay_admin');
    const session = token && this.sessions.get(token);
    if (!session) return null;
    if (session.expiresAt <= Date.now()) {
      this.sessions.delete(token);
      return null;
    }
    return { token, ...session };
  }

  csrfValid(request, session) {
    return session && equalText(request.headers['x-csrf-token'] || '', session.csrf);
  }

  loginBlocked(address) {
    const attempts = this.loginFailures.get(address) || [];
    const fresh = attempts.filter((at) => Date.now() - at < LOGIN_WINDOW_MS);
    this.loginFailures.set(address, fresh);
    return fresh.length >= LOGIN_MAX_FAILURES;
  }

  recordLoginFailure(address) {
    const attempts = this.loginFailures.get(address) || [];
    attempts.push(Date.now());
    this.loginFailures.set(address, attempts.filter((at) => Date.now() - at < LOGIN_WINDOW_MS));
  }

  passwordValid(value) {
    const candidate = typeof value === 'string' && value.length <= 256 ? value : '';
    const actual = pbkdf2Sync(candidate, this.config.passwordSalt, PASSWORD_ITERATIONS, 32, 'sha256');
    return timingSafeEqual(actual, this.config.passwordHash);
  }

  publicStatus(session) {
    const mqtt = this.getMqttState();
    const now = Date.now();
    const latest = currentJob(this.state);
    const deviceLastSeenAt = (uid) => this.state.deviceLastSeenAtByUid?.[uid] ||
      (uid === this.config.deviceUid ? this.state.deviceLastSeenAt : null);
    const testDevices = this.config.testDeviceUids.map((uid) => {
      const lastSeenAt = deviceLastSeenAt(uid);
      const deviceLastSeen = lastSeenAt ? Date.parse(lastSeenAt) : NaN;
      return {
        uid,
        name: this.state.deviceNames?.[uid] || '',
        customerTest: (this.config.customerTestDeviceUids || []).includes(uid),
        lastSeenAt,
        reachability: Number.isFinite(deviceLastSeen)
          ? (now - deviceLastSeen <= DEVICE_ONLINE_WINDOW_MS ? 'online' : 'offline') : 'unknown',
      };
    });
    return {
      csrfToken: session.csrf,
      brokerConnected: mqtt.ready === true,
      deviceUid: '',
      selectedDeviceUid: '',
      siteDeviceUid: this.state.siteDeviceUid || '',
      otpTemplate: validOtpTemplate(this.state.otpTemplate) ? this.state.otpTemplate : DEFAULT_OTP_TEMPLATE,
      otpMinutes: otpMinutes(this.state.otpMinutes),
      testDevices,
      deviceReachability: null,
      deviceLastSeenAt: null,
      destination: maskPhone(this.config.destination),
      testDestination: this.config.destination,
      message: latest?.message || this.config.message,
      canSubmit: !this.state.attempts.some((attempt) => ACTIVE_STATUSES.has(attempt.status)) &&
        unresolvedAttempts(this.state).length < MAX_UNRESOLVED_ATTEMPTS &&
        this.state.attempts.length < MAX_ATTEMPT_HISTORY,
      hasUnknownAttempts: this.state.attempts.some((attempt) => attempt.status === 'outcome_unknown'),
      unresolvedAttemptCount: unresolvedAttempts(this.state).length,
      attemptCount: this.state.attempts.length,
      attempts: this.state.attempts.filter((attempt) => !attempt.siteOtp).slice(-50).map((attempt) => ({
        id: attempt.id,
        requestId: attempt.requestId,
        deviceUid: attempt.deviceUid || this.config.deviceUid,
        status: attempt.status,
        message: attempt.message,
        createdAt: attempt.createdAt,
        updatedAt: attempt.updatedAt,
        queueExpiresAt: attempt.queueExpiresAt || null,
        resultErrorCode: attempt.resultErrorCode || null,
        receiptVerified: false,
      })),
      job: latest ? {
        id: latest.id,
        requestId: latest.requestId,
        deviceUid: latest.deviceUid || this.config.deviceUid,
        status: latest.status,
        createdAt: latest.createdAt,
        updatedAt: latest.updatedAt,
        queueExpiresAt: latest.queueExpiresAt || null,
        resultErrorCode: latest.resultErrorCode || null,
        receiptVerified: false,
      } : null,
    };
  }

  async updateFactoryDevice(action, deviceUid) {
    if (!this.manageFactoryDevice) return { status: 503, error: 'DEVICE_MANAGER_UNAVAILABLE' };
    if (this.deviceManagementBusy) return { status: 409, error: 'DEVICE_CHANGE_IN_PROGRESS' };
    if (!FACTORY_DEVICE_UID.test(deviceUid)) return { status: 400, error: 'INVALID_DEVICE_UID' };
    if (action === 'remove' && deviceUid === this.state.siteDeviceUid)
      return { status: 409, error: 'SITE_DEVICE_IN_USE' };
    if (this.state.attempts.some((attempt) => ACTIVE_STATUSES.has(attempt.status))) {
      return { status: 409, error: 'ACTIVE_TEST_IN_PROGRESS' };
    }
    this.deviceManagementBusy = true;
    try {
      const managed = await this.manageFactoryDevice({
        action,
        deviceUid,
        expectedUids: [...this.config.testDeviceUids],
      });
      if (!managed || managed.ok !== true || !Array.isArray(managed.testDeviceUids) ||
          managed.testDeviceUids.length > 32 || managed.testDeviceUids.some((uid) => !FACTORY_DEVICE_UID.test(uid)) ||
          !Array.isArray(managed.customerTestDeviceUids) ||
          managed.customerTestDeviceUids.some((uid) => !managed.testDeviceUids.includes(uid))) {
        const code = typeof managed?.error === 'string' ? managed.error : 'DEVICE_MANAGER_FAILED';
        const conflict = ['DEVICE_ALREADY_ALLOWED', 'DEVICE_NOT_ALLOWED', 'DEVICE_LIST_CHANGED_RELOAD_PANEL',
          'DEVICE_ALLOWLIST_FULL', 'DEVICE_AUTHORIZATION_CHANGED'].includes(code);
        const badRequest = ['DEVICE_CREDENTIALS_NOT_READY', 'DEVICE_ACL_NOT_READY', 'DEVICE_UID_INVALID',
          'CUSTOMER_DEVICE_NOT_AVAILABLE'].includes(code);
        return { status: conflict ? 409 : badRequest ? 400 : 503, error: code };
      }
      this.config.testDeviceUids = [...managed.testDeviceUids];
      this.config.customerTestDeviceUids = [...managed.customerTestDeviceUids];
      if (action === 'remove' && this.state.deviceNames?.[deviceUid]) {
        delete this.state.deviceNames[deviceUid];
        this.save();
      }
      if (this.state.siteDeviceUid && !this.config.testDeviceUids.includes(this.state.siteDeviceUid)) {
        this.state.siteDeviceUid = '';
        this.save();
      }
      this.probe = null;
      await this.reconfigureBroker();
      return { status: 200, testDeviceUids: [...this.config.testDeviceUids] };
    } catch (error) {
      const code = ['DEVICE_MANAGER_UNAVAILABLE', 'DEVICE_MANAGER_RESPONSE_INVALID'].includes(error?.message)
        ? 'DEVICE_MANAGER_UNAVAILABLE' : 'DEVICE_MANAGER_FAILED';
      return { status: 503, error: code };
    } finally {
      this.deviceManagementBusy = false;
    }
  }

  async handle(request, response) {
    let url;
    try { url = new URL(request.url, this.config.publicOrigin); }
    catch { json(response, 400, { error: 'BAD_REQUEST' }); return; }

    if (url.pathname === '/api/internal/otp-policy') {
      if (request.method !== 'GET' || !['127.0.0.1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress) ||
          !process.env.SMSRELAY_SITE_OTP_TOKEN ||
          !equalText(String(request.headers.authorization || ''), `Bearer ${process.env.SMSRELAY_SITE_OTP_TOKEN}`)) {
        json(response, 403, { error: 'FORBIDDEN' }); return;
      }
      json(response, 200, { minutes: otpMinutes(this.state.otpMinutes) }); return;
    }
    if (url.pathname === '/api/internal/site-otp') {
      if (request.method !== 'POST' || !['127.0.0.1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress) ||
          !process.env.SMSRELAY_SITE_OTP_TOKEN ||
          !equalText(String(request.headers.authorization || ''), `Bearer ${process.env.SMSRELAY_SITE_OTP_TOKEN}`)) {
        json(response, 403, { error: 'FORBIDDEN' }); return;
      }
      let body;
      try { body = await readJson(request); }
      catch { json(response, 400, { error: 'INVALID_JSON' }); return; }
      const deviceUid = this.state.siteDeviceUid;
      const seen = Date.parse(this.state.deviceLastSeenAtByUid?.[deviceUid] || '');
      const mqtt = this.getMqttState();
      if (!deviceUid || !this.config.testDeviceUids.includes(deviceUid) || !mqtt.ready || !mqtt.client ||
          !Number.isFinite(seen) || Date.now() - seen > DEVICE_ONLINE_WINDOW_MS) {
        json(response, 503, { error: 'SITE_DEVICE_UNAVAILABLE' }); return;
      }
      if (!validOtpDeadline(body?.expiresAt, this.state.otpMinutes)) {
        json(response, 410, { error: 'OTP_EXPIRED' }); return;
      }
      if (!UUID.test(String(body?.requestId || '')) || !normalizeTestDestination(body?.to) ||
          body.to !== normalizeTestDestination(body?.to) ||
          typeof body.code !== 'string' || !/^[0-9]{6}$/.test(body.code)) {
        json(response, 400, { error: 'INVALID_OTP_REQUEST' }); return;
      }
      // Persist the command ID before publish so a restart never replays an uncertain OTP.
      if (this.state.attempts.some((item) => item.id === body.requestId || item.requestId === body.requestId)) {
        json(response, 409, { error: 'DUPLICATE_REQUEST' }); return;
      }
      if (this.state.attempts.length >= MAX_ATTEMPT_HISTORY) {
        json(response, 503, { error: 'JOURNAL_FULL' }); return;
      }
      const stamp = new Date().toISOString();
      const attempt = { id: body.requestId, requestId: randomUUID(), deviceUid, status: 'queued',
        destination: body.to, message: '', createdAt: stamp, updatedAt: stamp,
        receiptVerified: false, resultEventId: null, siteOtp: true, deadlineMs:body.expiresAt };
      this.state.attempts.push(attempt);
      this.save();
      if (body.expiresAt <= Date.now()) {
        attempt.status = 'expired'; attempt.updatedAt = new Date().toISOString(); this.save();
        json(response, 410, { error: 'OTP_EXPIRED' }); return;
      }
      try {
        await mqtt.client.publishQos1(commandTopic(deviceUid), JSON.stringify({
          version: 1, command_id: body.requestId, type: 'sms.send', to: body.to,
          text: (validOtpTemplate(this.state.otpTemplate) ? this.state.otpTemplate : DEFAULT_OTP_TEMPLATE)
            .replace('اعتبار کد ۵ دقیقه است.', 'اعتبار کد {minutes} دقیقه است.')
            .replace('{minutes}', String(otpMinutes(this.state.otpMinutes)).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]))
            .replace('{code}', body.code),
          expires_at: Math.floor(body.expiresAt / 1000),
        }));
      } catch {
        attempt.status = 'outcome_unknown'; attempt.updatedAt = new Date().toISOString(); this.save();
        json(response, 503, { error: 'PUBLISH_UNCONFIRMED' }); return;
      }
      if (attempt.status === 'queued') {
        attempt.status = 'broker_accepted'; attempt.updatedAt = new Date().toISOString(); this.save();
      }
      json(response, 202, { status: 'broker_accepted' });
      return;
    }

    // The customer preview must not call the unauthenticated local test bridge
    // on a public host. Advertise the authenticated diagnostic entry point only.
    if (url.pathname === '/api/test-config' && request.method === 'GET') {
      json(response, 200, { mode: 'admin-auth-required', adminPath: '/admin', sendAvailable: false });
      return;
    }

    if (url.pathname.startsWith('/api/v1/')) {
      await proxyCustomerApi(request, response, url);
      return;
    }

    if (url.pathname.startsWith('/api/admin/')) {
      await this.handleApi(request, response, url.pathname);
      return;
    }

    const asset = STATIC_FILES.get(url.pathname);
    if (!asset || request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(404, { 'cache-control': 'no-store' }).end();
      return;
    }
    await serveAsset(request, response, this.config.webRoot, asset);
  }

  async handleApi(request, response, path) {
    if (path === '/api/admin/login' && request.method === 'POST') {
      if (!this.sameOrigin(request)) { json(response, 403, { error: 'ORIGIN_NOT_ALLOWED' }); return; }
      const address = forwardedAddress(request);
      if (this.loginBlocked(address)) { json(response, 429, { error: 'LOGIN_RATE_LIMITED' }); return; }
      if (!request.headers['content-type']?.startsWith('application/json')) {
        json(response, 415, { error: 'JSON_REQUIRED' }); return;
      }
      let body;
      try { body = await readJson(request); }
      catch (error) {
        json(response, error.message === 'BODY_TOO_LARGE' ? 413 : 400,
          { error: error.message === 'BODY_TOO_LARGE' ? 'BODY_TOO_LARGE' : 'INVALID_JSON' });
        return;
      }
      const userOk = equalText(body?.username || '', this.config.adminUser);
      const passOk = this.passwordValid(body?.password);
      if (!userOk || !passOk) {
        this.recordLoginFailure(address);
        json(response, 401, { error: 'INVALID_CREDENTIALS' });
        return;
      }
      this.loginFailures.delete(address);
      if (this.sessions.size >= 100) {
        const oldest = this.sessions.keys().next().value;
        if (oldest) this.sessions.delete(oldest);
      }
      const token = randomBytes(32).toString('base64url');
      const session = { csrf: randomBytes(24).toString('base64url'), expiresAt: Date.now() + SESSION_MAX_AGE_MS };
      this.sessions.set(token, session);
      response.setHeader('set-cookie',
        `smsrelay_admin=${token}; Path=/api/admin; Max-Age=${SESSION_MAX_AGE_MS / 1000}; HttpOnly; Secure; SameSite=Strict`);
      json(response, 200, { ok: true });
      return;
    }

    const session = this.sessionFor(request);
    if (path === '/api/admin/status' && request.method === 'GET') {
      if (!session) { json(response, 401, { error: 'AUTH_REQUIRED' }); return; }
      json(response, 200, this.publicStatus(session));
      return;
    }

    if (path === '/api/admin/otp-policy' && request.method === 'POST') {
      if (!session) { json(response, 401, { error: 'AUTH_REQUIRED' }); return; }
      if (!this.sameOrigin(request) || !this.csrfValid(request, session)) {
        json(response, 403, { error: 'CSRF_REJECTED' }); return;
      }
      if (!request.headers['content-type']?.startsWith('application/json')) {
        json(response, 415, { error: 'JSON_REQUIRED' }); return;
      }
      let body;
      try { body = await readJson(request); } catch { json(response, 400, { error: 'INVALID_JSON' }); return; }
      if (!validOtpMinutes(body?.minutes)) { json(response, 400, { error: 'INVALID_MINUTES' }); return; }
      const previous = this.state.otpMinutes;
      this.state.otpMinutes = body.minutes;
      try { this.save(); } catch { this.state.otpMinutes = previous; json(response, 503, { error: 'SAVE_FAILED' }); return; }
      json(response, 200, { ok: true, minutes: body.minutes }); return;
    }
    if (path === '/api/admin/otp-template' && request.method === 'POST') {
      if (!session) { json(response, 401, { error: 'AUTH_REQUIRED' }); return; }
      if (!this.sameOrigin(request) || !this.csrfValid(request, session)) {
        json(response, 403, { error: 'CSRF_REJECTED' }); return;
      }
      if (!request.headers['content-type']?.startsWith('application/json')) {
        json(response, 415, { error: 'JSON_REQUIRED' }); return;
      }
      let body;
      try { body = await readJson(request); } catch { json(response, 400, { error: 'INVALID_JSON' }); return; }
      if (!validOtpTemplate(body?.template)) { json(response, 400, { error: 'INVALID_TEMPLATE' }); return; }
      const previous = this.state.otpTemplate;
      this.state.otpTemplate = body.template;
      try { this.save(); } catch { this.state.otpTemplate = previous; json(response, 503, { error: 'SAVE_FAILED' }); return; }
      json(response, 200, { ok: true }); return;
    }

    if (path === '/api/admin/device-share' && request.method === 'POST') {
      if (!session) return json(response,401,{error:'AUTH_REQUIRED'});
      if (!this.sameOrigin(request) || !this.csrfValid(request,session)) return json(response,403,{error:'CSRF_REJECTED'});
      const input = await readJson(request).catch(()=>null);
      if (!input || !['grant','revoke'].includes(input.action) ||
          (input.action === 'grant' && (input.deviceUid !== this.state.siteDeviceUid || !input.deviceUid || !/^\+989\d{9}$/.test(input.phone || ''))) ||
          (input.action === 'revoke' && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.organizationId || '')))
        return json(response,400,{error:'INVALID_SHARE'});
      try { return json(response,200,await handoff(input,'device-share')); }
      catch (err) { return json(response,err.status === 404 ? 404 : 503,
        {error:err.status === 404 ? 'ACCOUNT_OR_DEVICE_NOT_FOUND' : 'SHARE_UNAVAILABLE'}); }
    }
    if (path === '/api/admin/site-device-grants' && request.method === 'GET') {
      if (!session) return json(response,401,{error:'AUTH_REQUIRED'});
      if (request.headers['sec-fetch-site'] && !['same-origin','none'].includes(request.headers['sec-fetch-site']))
        return json(response,403,{error:'FORBIDDEN'});
      try { return json(response,200,await handoff({},'site-device-grants')); }
      catch { return json(response,503,{error:'SHARE_UNAVAILABLE'}); }
    }
    if (path === '/api/admin/handoff' && request.method === 'POST') {
      if (!session) return json(response,401,{error:'AUTH_REQUIRED'});
      if (!this.sameOrigin(request) || !this.csrfValid(request,session)) return json(response,403,{error:'CSRF_REJECTED'});
      const input = await readJson(request).catch(()=>null);
      if (!input || !this.config.testDeviceUids.includes(input.deviceUid) ||
          !['issue','inspect','revoke'].includes(input.action)) return json(response,400,{error:'INVALID_HANDOFF'});
      if (this.handoffBusy || input.deviceUid === this.state.siteDeviceUid)
        return json(response,409,{error:'DEVICE_PROTECTED'});
      this.handoffBusy = true;
      try {
        if (input.action === 'issue') {
          const allowed = await this.manageFactoryDevice?.({action:'authorize',deviceUid:input.deviceUid});
          if (!allowed?.ok) return json(response,409,{error:'DEVICE_PROTECTED'});
        }
        return json(response,200,await handoff(input));
      } catch { return json(response,503,{error:'HANDOFF_UNAVAILABLE'}); }
      finally { this.handoffBusy=false; }
    }
    if (path === '/api/admin/site-device' && request.method === 'POST') {
      if (!session) { json(response, 401, { error: 'AUTH_REQUIRED' }); return; }
      if (!this.sameOrigin(request) || !this.csrfValid(request, session)) {
        json(response, 403, { error: 'CSRF_REJECTED' }); return;
      }
      if (!request.headers['content-type']?.startsWith('application/json')) {
        json(response, 415, { error: 'JSON_REQUIRED' }); return;
      }
      let body;
      try { body = await readJson(request); }
      catch { json(response, 400, { error: 'INVALID_JSON' }); return; }
      if (!body || Object.keys(body).length !== 1 || typeof body.deviceUid !== 'string' ||
          (body.deviceUid && (!FACTORY_DEVICE_UID.test(body.deviceUid) ||
            !this.config.testDeviceUids.includes(body.deviceUid)))) {
        json(response, 400, { error: 'SITE_DEVICE_NOT_AVAILABLE' }); return;
      }
      if (this.handoffBusy) return json(response,409,{error:'DEVICE_BUSY'});
      this.handoffBusy = true;
      try {
      if (body.deviceUid) {
        if (process.env.SMSRELAY_SITE_OTP_TOKEN && (await handoff({action:'inspect',deviceUid:body.deviceUid})).expiry)
          return json(response,409,{error:'REVOKE_HANDOFF_FIRST'});
        const authorization = await this.manageFactoryDevice?.({ action: 'authorize', deviceUid: body.deviceUid });
        if (!authorization?.ok) { json(response, 409, { error: 'DEVICE_AUTHORIZATION_CHANGED' }); return; }
      }
      const previous = this.state.siteDeviceUid || '';
      if (process.env.SMSRELAY_SITE_OTP_TOKEN) {
        try { await handoff({deviceUid:body.deviceUid},'site-device-binding'); }
        catch { return json(response,503,{error:'SITE_DEVICE_BINDING_FAILED'}); }
      }
      this.state.siteDeviceUid = body.deviceUid;
      try { this.save(); }
      catch {
        this.state.siteDeviceUid = previous;
        if (process.env.SMSRELAY_SITE_OTP_TOKEN) await handoff({deviceUid:previous},'site-device-binding').catch(()=>{});
        json(response, 503, { error: 'SITE_DEVICE_SAVE_FAILED' }); return;
      }
      json(response, 200, { ok: true, siteDeviceUid: body.deviceUid });
      return;
      } finally { this.handoffBusy=false; }
    }

    if (path === '/api/admin/device-name' && request.method === 'POST') {
      if (!session) { json(response, 401, { error: 'AUTH_REQUIRED' }); return; }
      if (!this.sameOrigin(request) || !this.csrfValid(request, session)) {
        json(response, 403, { error: 'CSRF_REJECTED' }); return;
      }
      if (!request.headers['content-type']?.startsWith('application/json')) {
        json(response, 415, { error: 'JSON_REQUIRED' }); return;
      }
      let body;
      try { body = await readJson(request); }
      catch { json(response, 400, { error: 'INVALID_JSON' }); return; }
      if (!body || Object.keys(body).length !== 2 || typeof body.deviceUid !== 'string' ||
          !this.config.testDeviceUids.includes(body.deviceUid) || typeof body.name !== 'string' ||
          (body.name !== '' && !validDeviceName(body.name))) {
        json(response, 400, { error: 'INVALID_DEVICE_NAME' }); return;
      }
      const previous = { ...(this.state.deviceNames || {}) };
      this.state.deviceNames = { ...previous };
      if (body.name) this.state.deviceNames[body.deviceUid] = body.name;
      else delete this.state.deviceNames[body.deviceUid];
      try { this.save(); }
      catch { this.state.deviceNames = previous; json(response, 503, { error: 'DEVICE_NAME_SAVE_FAILED' }); return; }
      json(response, 200, { ok: true, deviceUid: body.deviceUid, name: body.name });
      return;
    }

    if (path === '/api/admin/test-devices' && request.method === 'POST') {
      if (!session) { json(response, 401, { error: 'AUTH_REQUIRED' }); return; }
      if (!this.sameOrigin(request) || !this.csrfValid(request, session)) {
        json(response, 403, { error: 'CSRF_REJECTED' }); return;
      }
      if (!request.headers['content-type']?.startsWith('application/json')) {
        json(response, 415, { error: 'JSON_REQUIRED' }); return;
      }
      let body;
      try { body = await readJson(request); }
      catch { json(response, 400, { error: 'INVALID_JSON' }); return; }
      if (!['add', 'add_customer', 'remove'].includes(body?.action) || typeof body.deviceUid !== 'string') {
        json(response, 400, { error: 'INVALID_DEVICE_REQUEST' }); return;
      }
      const result = await this.updateFactoryDevice(body.action, body.deviceUid);
      json(response, result.status, result.status === 200
        ? { ok: true, testDeviceUids: result.testDeviceUids }
        : { error: result.error });
      return;
    }

    if (path === '/api/admin/logout' && request.method === 'POST') {
      if (!session) { json(response, 401, { error: 'AUTH_REQUIRED' }); return; }
      if (!this.sameOrigin(request) || !this.csrfValid(request, session)) {
        json(response, 403, { error: 'CSRF_REJECTED' }); return;
      }
      this.sessions.delete(session.token);
      response.setHeader('set-cookie', 'smsrelay_admin=; Path=/api/admin; Max-Age=0; HttpOnly; Secure; SameSite=Strict');
      json(response, 200, { ok: true });
      return;
    }

    if (path === '/api/admin/test' && request.method === 'POST') {
      if (!session) { json(response, 401, { error: 'AUTH_REQUIRED' }); return; }
      if (!this.sameOrigin(request) || !this.csrfValid(request, session)) {
        json(response, 403, { error: 'CSRF_REJECTED' }); return;
      }
      if (!request.headers['content-type']?.startsWith('application/json')) {
        json(response, 415, { error: 'JSON_REQUIRED' }); return;
      }
      let body;
      try { body = await readJson(request); }
      catch (error) {
        json(response, error.message === 'BODY_TOO_LARGE' ? 413 : 400,
          { error: error.message === 'BODY_TOO_LARGE' ? 'BODY_TOO_LARGE' : 'INVALID_JSON' });
        return;
      }
      if (!UUID.test(String(body?.requestId || ''))) {
        json(response, 400, { error: 'INVALID_REQUEST_ID' }); return;
      }
      if (this.deviceManagementBusy) {
        json(response, 409, { error: 'DEVICE_CHANGE_IN_PROGRESS' }); return;
      }
      const deviceUid = typeof body.deviceUid === 'string' ? body.deviceUid : this.config.deviceUid;
      if (!this.config.testDeviceUids.includes(deviceUid)) {
        json(response, 400, { error: 'TEST_DEVICE_NOT_CONFIGURED' }); return;
      }
      let message;
      try { message = validateSmsMessage(body?.message); }
      catch (error) {
        const status = error.message === 'SMS_MESSAGE_TOO_LARGE' ? 413 : 400;
        json(response, status, { error: error.message });
        return;
      }
      const destination = body?.to === undefined ? this.config.destination : normalizeTestDestination(body.to);
      if (!destination) { json(response, 400, { error: 'INVALID_TEST_DESTINATION' }); return; }
      const repeatedRequest = this.state.attempts.find((attempt) => attempt.requestId === body.requestId);
      if (repeatedRequest) {
        if (repeatedRequest.message !== message ||
            (repeatedRequest.deviceUid || this.config.deviceUid) !== deviceUid ||
            (/^\+989\d{9}$/.test(repeatedRequest.destination) ? repeatedRequest.destination : this.config.destination) !== destination) {
          json(response, 409, { error: 'REQUEST_ID_CONFLICT' }); return;
        }
        json(response, 202, { id: repeatedRequest.id, status: repeatedRequest.status, idempotent: true });
        return;
      }
      const hasUnknownAttempts = this.state.attempts.some((attempt) => attempt.status === 'outcome_unknown');
      if (body?.confirm !== true ||
          (hasUnknownAttempts && body?.acknowledgeUnknown !== true) ||
          (!hasUnknownAttempts && body?.acknowledgeUnknown === true)) {
        json(response, 400, { error: 'EXPLICIT_CONFIRMATION_REQUIRED' }); return;
      }
      if (this.state.attempts.some((attempt) => ACTIVE_STATUSES.has(attempt.status))) {
        json(response, 409, { error: 'PREVIOUS_ATTEMPT_ACTIVE' }); return;
      }
      if (unresolvedAttempts(this.state).length >= MAX_UNRESOLVED_ATTEMPTS) {
        json(response, 409, { error: 'DEVICE_JOURNAL_CAPACITY_REACHED' }); return;
      }
      if (this.state.attempts.length >= MAX_ATTEMPT_HISTORY) {
        json(response, 409, { error: 'ATTEMPT_HISTORY_FULL' }); return;
      }
      const now = new Date().toISOString();
      const attempt = {
        id: randomUUID(), requestId: body.requestId, deviceUid, status: 'waiting_device',
        destination, message,
        createdAt: now, updatedAt: now, receiptVerified: false, resultEventId: null,
        queueExpiresAt: new Date(Date.now() + QUEUE_TTL_MS).toISOString(),
        targetHash: this.targetHash(deviceUid, destination),
      };
      this.state.attempts.push(attempt);
      try { this.save(); }
      catch (error) { this.state.attempts.pop(); throw error; }
      await this.pumpQueue();
      json(response, 202, { id: attempt.id, status: attempt.status });
      return;
    }

    if (path === '/api/admin/cancel' && request.method === 'POST') {
      if (!session) { json(response, 401, { error: 'AUTH_REQUIRED' }); return; }
      if (!this.sameOrigin(request) || !this.csrfValid(request, session)) {
        json(response, 403, { error: 'CSRF_REJECTED' }); return;
      }
      if (!request.headers['content-type']?.startsWith('application/json')) {
        json(response, 415, { error: 'JSON_REQUIRED' }); return;
      }
      let body;
      try { body = await readJson(request); }
      catch { json(response, 400, { error: 'INVALID_JSON' }); return; }
      const attempt = this.state.attempts.find((item) => item.id === body?.id);
      if (!attempt) { json(response, 404, { error: 'ATTEMPT_NOT_FOUND' }); return; }
      if (attempt.status !== 'waiting_device' && attempt.status !== 'cancelled') {
        json(response, 409, { error: 'ATTEMPT_NOT_CANCELLABLE' }); return;
      }
      attempt.status = 'cancelled';
      attempt.updatedAt = new Date().toISOString();
      if (this.probe?.attemptId === attempt.id) this.probe = null;
      this.save();
      json(response, 200, { id: attempt.id, status: attempt.status });
      return;
    }

    if (path.startsWith('/api/admin/')) {
      json(response, session ? 404 : 401, { error: session ? 'NOT_FOUND' : 'AUTH_REQUIRED' });
      return;
    }
    response.writeHead(404, { 'cache-control': 'no-store' }).end();
  }

  async handleDeviceMessage(topic, payload) {
    let event;
    try { event = JSON.parse(Buffer.from(payload).toString('utf8')); }
    catch { return; }
    const deviceEventUid = this.config.testDeviceUids.find((uid) => topic === deviceEventTopic(uid));
    if (deviceEventUid) {
      if (event?.version === 1 && event.type === 'device.ping.result' && event.status === 'PONG' &&
          UUID.test(String(event.event_id || '')) &&
          Object.keys(event).sort().join(',') === 'command_id,event_id,status,type,version') {
        const probe = this.probe;
        if (!probe || probe.deviceUid !== deviceEventUid || event.command_id !== probe.id ||
            probe.deadline <= Date.now()) return;
        this.probe = null; // consume before any await; duplicate PONGs cannot dispatch twice
        this.recordDeviceSeen(deviceEventUid);
        await this.dispatchWaiting(probe);
        return;
      }
      if (event?.version !== 1 || event.type !== 'device.online' || !UUID.test(String(event.event_id || '')) ||
          Object.keys(event).sort().join(',') !== 'event_id,type,version') return;
      this.recordDeviceSeen(deviceEventUid);
      this.save();
      await this.pumpQueue();
      return;
    }
    const messageEventUid = this.config.testDeviceUids.find((uid) => topic === messageEventTopic(uid));
    if (!messageEventUid || event?.version !== 1 ||
        event.type !== 'sms.result' || !UUID.test(String(event.command_id || '')) ||
        !UUID.test(String(event.event_id || '')) || !DEVICE_STATUSES.has(event.status) ||
        event.receipt_verified !== false ||
        !['command_id,event_id,receipt_verified,status,type,version',
          'command_id,error_code,event_id,receipt_verified,status,type,version'].includes(Object.keys(event).sort().join(',')) ||
        (event.error_code !== undefined && (typeof event.error_code !== 'string' || !/^[A-Z0-9_-]{1,48}$/.test(event.error_code)))) return;
    const attempt = this.state.attempts.find((candidate) => candidate.id === event.command_id);
    if (!attempt || (attempt.deviceUid || this.config.deviceUid) !== messageEventUid) return;
    if (attempt.resultEventId) {
      if (attempt.resultEventId === event.event_id && attempt.resultStatus === event.status) {
        await this.acknowledgeDeviceResult(attempt, event.event_id);
      }
      return;
    }
    if (!DISPATCHED_STATUSES.has(attempt.status) && attempt.status !== 'outcome_unknown') return;
    attempt.status = DEVICE_STATUSES.get(event.status);
    attempt.updatedAt = new Date().toISOString();
    attempt.receiptVerified = false;
    attempt.resultEventId = event.event_id;
    attempt.resultStatus = event.status;
    attempt.resultErrorCode = event.error_code || null;
    this.state.deviceLastSeenAtByUid[messageEventUid] = attempt.updatedAt;
    if (messageEventUid === this.config.deviceUid) this.state.deviceLastSeenAt = attempt.updatedAt;
    if (this.timeoutAttemptId === attempt.id) {
      clearTimeout(this.timeout);
      this.timeout = null;
      this.timeoutAttemptId = null;
    }
    this.save();
    await this.acknowledgeDeviceResult(attempt, event.event_id);
  }

  recordDeviceSeen(deviceUid) {
    const seenAt = new Date().toISOString();
    this.state.deviceLastSeenAtByUid[deviceUid] = seenAt;
    if (deviceUid === this.config.deviceUid) this.state.deviceLastSeenAt = seenAt;
  }

  async acknowledgeDeviceResult(attempt, eventId) {
    const mqtt = this.getMqttState();
    if (mqtt.ready !== true || !mqtt.client) return;
    try {
      await mqtt.client.publishQos1(commandTopic(attempt.deviceUid || this.config.deviceUid), JSON.stringify({
        version: 1, type: 'sms.result.ack', command_id: attempt.id, event_id: eventId,
      }));
    } catch {
      console.warn('[smsrelay-admin] result_ack=unconfirmed retry_on_device_replay=true');
    }
  }

  markBrokerUnavailable() {
    this.probe = null;
    const attempt = [...this.state.attempts].reverse().find((candidate) => DISPATCHED_STATUSES.has(candidate.status));
    if (!attempt) return;
    attempt.status = 'outcome_unknown';
    attempt.updatedAt = new Date().toISOString();
    if (this.timeoutAttemptId === attempt.id) {
      clearTimeout(this.timeout);
      this.timeout = null;
      this.timeoutAttemptId = null;
    }
    this.save();
  }
}

export function createAdminServer(options) {
  return new SmsRelayAdminService(options);
}

export async function startProductionService(env = process.env) {
  const config = configFromEnv(env);
  let mqtt = { client: null, ready: false };
  let reconfigureBroker = async () => {};
  const admin = new SmsRelayAdminService({
    config,
    getMqttState: () => mqtt,
    manageFactoryDevice: (request) => requestDeviceManager(config.deviceManagerSocket, request),
    reconfigureBroker: () => reconfigureBroker(),
  });
  const queueTimer = setInterval(() => {
    void admin.pumpQueue().catch(() => console.error('[smsrelay-admin] queue_tick=failed'));
  }, 5000);
  queueTimer.unref();
  let reconnectTimer = null;
  let reconnectDelay = 1000;
  let stopping = false;

  const scheduleReconnect = () => {
    if (stopping || reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      void connectMqtt();
    }, reconnectDelay);
    reconnectTimer.unref();
    reconnectDelay = Math.min(reconnectDelay * 2, 60_000);
  };

  const connectMqtt = async () => {
    if (stopping) return;
    const client = new MqttWssClient({
      uri: config.mqttUri,
      username: config.mqttUser,
      password: config.mqttPassword,
      clientId: `smsrelay-admin-${randomUUID()}`,
      timeoutMs: 10_000,
    });
    mqtt = { client, ready: false };
    client.on('message', (topic, payload) => {
      void admin.handleDeviceMessage(topic, payload).catch(() => {
        console.error('[smsrelay-admin] result_persistence=failed automatic_retry=false');
      });
    });
    client.on('close', () => {
      if (mqtt.client !== client || stopping) return;
      mqtt = { client: null, ready: false };
      try { admin.markBrokerUnavailable(); }
      catch { console.error('[smsrelay-admin] state_write=failed automatic_retry=false'); }
      console.warn('[smsrelay-admin] broker=disconnected');
      scheduleReconnect();
    });
    client.on('error', () => { if (mqtt.client === client) mqtt.ready = false; });
    try {
      await client.connect();
      for (const deviceUid of admin.config.testDeviceUids) {
        await client.subscribe(messageEventTopic(deviceUid));
        await client.subscribe(deviceEventTopic(deviceUid));
      }
      if (mqtt.client !== client || stopping) { client.close(); return; }
      mqtt.ready = true;
      await admin.pumpQueue();
      reconnectDelay = 1000;
      console.info(`[smsrelay-admin] broker=connected transport=${new URL(config.mqttUri).protocol === 'wss:' ? 'wss' : 'loopback_ws'}`);
    } catch (error) {
      if (mqtt.client === client) mqtt = { client: null, ready: false };
      client.close();
      client.socket?.close();
      const detail = String(error?.message || error?.code || error?.name || 'MQTT_UNKNOWN')
        .replaceAll(config.mqttPassword, '[redacted]')
        .replaceAll(config.mqttUser, '[redacted]');
      const code = detail.replace(/[^A-Z0-9_]/gi, '_').replace(/_+/g, '_').slice(0, 72) || 'MQTT_UNKNOWN';
      console.warn(`[smsrelay-admin] broker=connection_failed code=${code} retry_scheduled=true`);
      scheduleReconnect();
    }
  };

  reconfigureBroker = async () => {
    if (stopping) throw new Error('SERVICE_STOPPING');
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
    const previous = mqtt.client;
    mqtt = { client: null, ready: false };
    if (previous) {
      previous.close();
      previous.socket?.close();
    }
    await connectMqtt();
  };

  if (process.env.SMSRELAY_SITE_OTP_TOKEN) {
    try { await handoff({deviceUid:admin.state.siteDeviceUid || ''},'site-device-binding'); }
    catch { console.warn('[smsrelay-admin] site_device_binding_sync_failed'); }
  }
  const server = admin.server;
  await new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(config.port, config.bind, () => {
      server.removeListener('error', rejectListen);
      resolveListen();
    });
  });
  console.info(`[smsrelay-admin] listening=${config.bind}:${config.port} public_path=/admin`);
  void connectMqtt();

  const shutdown = () => {
    stopping = true;
    clearInterval(queueTimer);
    clearTimeout(admin.timeout);
    clearTimeout(reconnectTimer);
    if (mqtt.client) mqtt.client.close();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 2000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  return { admin, server, shutdown };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { await startProductionService(); }
  catch (error) {
    console.error(`[smsrelay-admin] startup_failed=${error.message.replace(/[^A-Z0-9_]/g, '') || 'CONFIG_INVALID'}`);
    process.exitCode = 1;
  }
}
