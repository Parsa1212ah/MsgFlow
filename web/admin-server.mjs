import { existsSync, mkdirSync, openSync, readFileSync, renameSync, closeSync, fsyncSync, writeFileSync, chmodSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pbkdf2Sync, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { MqttWssClient } from './mqtt-wss-client.mjs';

const PASSWORD_ITERATIONS = 600_000;
const MAX_BODY_BYTES = 4096;
const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 5;
const JOB_TIMEOUT_MS = 120_000;
const MAX_SMS_MESSAGE_BYTES = 512;
const COMMAND_TOPIC = 'smsrelay/v1/devices/diagnostic/command';
const RESULT_TOPIC = 'smsrelay/v1/devices/diagnostic/events/test-sms';
const CUSTOMER_API_ORIGIN = process.env.SMSRELAY_CUSTOMER_API_ORIGIN || 'http://127.0.0.1:8110';
const CUSTOMER_API_MAX_BODY_BYTES = 32 * 1024;
const ACTIVE_STATUSES = new Set(['queued', 'broker_accepted']);
const DEVICE_STATUSES = new Map([
  ['MODEM_ACCEPTED', 'modem_accepted'],
  ['MODEM_REJECTED', 'modem_rejected'],
  ['OUTCOME_UNKNOWN', 'outcome_unknown'],
  ['NOT_SUBMITTED', 'not_submitted'],
  ['DUPLICATE_REFUSED', 'duplicate_refused'],
]);
const STORED_STATUSES = new Set([...ACTIVE_STATUSES, ...DEVICE_STATUSES.values(), 'device_error']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const STATIC_FILES = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/app.html', ['app.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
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
  if (!/^\+989\d{9}$/.test(destination)) throw new Error('CONFIG_INVALID_SMSRELAY_TEST_DESTINATION');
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
  return { version: 1, used: false, job: null };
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
  if (state?.version !== 1 || typeof state.used !== 'boolean' ||
      (!state.used && state.job !== null) ||
      (state.used && (!state.job || !UUID.test(state.job.id) || !STORED_STATUSES.has(state.job.status) ||
        !Number.isFinite(Date.parse(state.job.createdAt)) || !Number.isFinite(Date.parse(state.job.updatedAt))))) {
    throw new Error('STATE_FILE_INVALID');
  }
  return state;
}

function equalText(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && timingSafeEqual(a, b);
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
  constructor({ config, getMqttState = () => ({ ready: false, client: null }) }) {
    this.config = config;
    this.getMqttState = getMqttState;
    this.state = readState(config.stateFile);
    this.sessions = new Map();
    this.loginFailures = new Map();
    this.timeout = null;
    if (this.state.used && this.state.job && ACTIVE_STATUSES.has(this.state.job.status)) {
      this.state.job.status = 'outcome_unknown';
      this.state.job.updatedAt = new Date().toISOString();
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
    return {
      csrfToken: session.csrf,
      brokerConnected: mqtt.ready === true,
      deviceReachability: 'unknown',
      destination: maskPhone(this.config.destination),
      message: this.state.job?.message || this.config.message,
      oneShotUsed: this.state.used,
      job: this.state.job ? {
        id: this.state.job.id,
        status: this.state.job.status,
        createdAt: this.state.job.createdAt,
        updatedAt: this.state.job.updatedAt,
        receiptVerified: false,
      } : null,
    };
  }

  async handle(request, response) {
    let url;
    try { url = new URL(request.url, this.config.publicOrigin); }
    catch { json(response, 400, { error: 'BAD_REQUEST' }); return; }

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
      if (body?.deviceReady !== true || body?.confirm !== true || body?.phrase !== 'SEND TEST') {
        json(response, 400, { error: 'EXPLICIT_CONFIRMATION_REQUIRED' }); return;
      }
      let message;
      try { message = validateSmsMessage(body?.message); }
      catch (error) {
        const status = error.message === 'SMS_MESSAGE_TOO_LARGE' ? 413 : 400;
        json(response, status, { error: error.message });
        return;
      }
      if (this.state.used) { json(response, 409, { error: 'ONE_SHOT_ALREADY_USED' }); return; }
      const mqtt = this.getMqttState();
      if (mqtt.ready !== true || !mqtt.client) { json(response, 503, { error: 'BROKER_NOT_CONNECTED' }); return; }

      const now = new Date().toISOString();
      this.state.used = true;
      this.state.job = {
        id: randomUUID(), status: 'queued', destination: maskPhone(this.config.destination),
        message, createdAt: now, updatedAt: now, receiptVerified: false,
      };
      this.save();
      this.timeout = setTimeout(() => {
        if (this.state.job && ACTIVE_STATUSES.has(this.state.job.status)) {
          this.state.job.status = 'outcome_unknown';
          this.state.job.updatedAt = new Date().toISOString();
          try { this.save(); }
          catch { console.error('[smsrelay-admin] state_write=failed automatic_retry=false'); }
        }
      }, JOB_TIMEOUT_MS);
      this.timeout.unref();

      try {
        const command = JSON.stringify({ command_id: this.state.job.id, type: 'sms.test.send', version: 2, message });
        await mqtt.client.publishQos1(COMMAND_TOPIC, command);
        if (this.state.job && ACTIVE_STATUSES.has(this.state.job.status) && this.state.job.status === 'queued') {
          this.state.job.status = 'broker_accepted';
          this.state.job.updatedAt = new Date().toISOString();
          this.save();
        }
      } catch {
        if (this.state.job && ACTIVE_STATUSES.has(this.state.job.status)) {
          this.state.job.status = 'outcome_unknown';
          this.state.job.updatedAt = new Date().toISOString();
          this.save();
        }
      }
      json(response, 202, { id: this.state.job.id, status: this.state.job.status });
      return;
    }

    if (path.startsWith('/api/admin/')) {
      json(response, session ? 404 : 401, { error: session ? 'NOT_FOUND' : 'AUTH_REQUIRED' });
      return;
    }
    response.writeHead(404, { 'cache-control': 'no-store' }).end();
  }

  async handleDeviceMessage(topic, payload) {
    if (topic !== RESULT_TOPIC || !this.state.job) return;
    let event;
    try { event = JSON.parse(Buffer.from(payload).toString('utf8')); }
    catch { return; }
    if (event?.version !== 2 || event.command_id !== this.state.job.id ||
        !DEVICE_STATUSES.has(event.status) || event.receipt_verified !== false) return;
    // Late PUBACKs, duplicate deliveries and contradictory modem reports must
    // never replace a known outcome. A late result may resolve an unknown one.
    if (!ACTIVE_STATUSES.has(this.state.job.status) && this.state.job.status !== 'outcome_unknown') return;
    const status = DEVICE_STATUSES.get(event.status);
    this.state.job.status = status;
    this.state.job.updatedAt = new Date().toISOString();
    this.state.job.receiptVerified = false;
    clearTimeout(this.timeout);
    this.save();
  }

  markBrokerUnavailable() {
    if (!this.state.job || !ACTIVE_STATUSES.has(this.state.job.status)) return;
    this.state.job.status = 'outcome_unknown';
    this.state.job.updatedAt = new Date().toISOString();
    this.save();
  }
}

export function createAdminServer(options) {
  return new SmsRelayAdminService(options);
}

export async function startProductionService(env = process.env) {
  const config = configFromEnv(env);
  let mqtt = { client: null, ready: false };
  const admin = new SmsRelayAdminService({ config, getMqttState: () => mqtt });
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
      await client.subscribe(RESULT_TOPIC);
      if (mqtt.client !== client || stopping) { client.close(); return; }
      mqtt.ready = true;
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
