import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createOtpCode, normalizeIranianMobile, otpDigest, verifyOtpDigest, validateProfile,
  validateNationalCard, OTP_TTL_MS, OTP_COOLDOWN_MS, OTP_WINDOW_MS, OTP_MAX_PER_WINDOW,
  OTP_MAX_GUESSES } from './phone-onboarding.mjs';

const WEB_ROOT = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.SMSRELAY_LOCAL_PORT || 4174);
const HOST = process.env.SMSRELAY_LOCAL_HOST || '127.0.0.1';
const DATA_FILE = resolve(process.env.SMSRELAY_LOCAL_DATA || join(WEB_ROOT, '.local-customer-data.json'));
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 16 * 1024;
const PUBLIC_ASSETS = new Set(['index.html', 'app.html', 'app.js', 'styles.css']);
const OTP_SECRET = process.env.SMSRELAY_LOCAL_OTP_SECRET || '';
const OTP_SENDER_URL = process.env.SMSRELAY_LOCAL_OTP_SENDER_URL || '';
const OTP_SENDER_TOKEN = process.env.SMSRELAY_LOCAL_OTP_SENDER_TOKEN || '';
const CARD_DIR = resolve(process.env.SMSRELAY_LOCAL_CARD_DIR || join(dirname(DATA_FILE), '.smsrelay-cards'));

const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
};

function emptyState() { return { users: [], sessions: [], devices: [], messages: [], apiKeys: [], otpChallenges: [] }; }
async function readState() {
  try { return { ...emptyState(), ...JSON.parse(await fs.readFile(DATA_FILE, 'utf8')) }; }
  catch (error) { if (error.code !== 'ENOENT') throw error; return emptyState(); }
}
async function writeState(state) {
  await fs.mkdir(dirname(DATA_FILE), { recursive: true, mode: 0o700 });
  const tmp = `${DATA_FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  await fs.rename(tmp, DATA_FILE);
}
function id(prefix) { return `${prefix}_${randomBytes(9).toString('hex')}`; }
function now() { return new Date().toISOString(); }
function hashPassword(password, salt) { return scryptSync(password, salt, 32); }
function passwordRecord(password) {
  const salt = randomBytes(16);
  return { salt: salt.toString('base64'), hash: hashPassword(password, salt).toString('base64') };
}
function verifyPassword(password, record) {
  try {
    const actual = hashPassword(password, Buffer.from(record.salt, 'base64'));
    const expected = Buffer.from(record.hash, 'base64');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch { return false; }
}
function publicUser(user) { return { id: user.id, name: user.name || '', email: user.email || null,
  phone: user.phone || null, profile_complete: user.profileCompleted !== false,
  card_uploaded: !!user.cardFile, createdAt: user.createdAt }; }
function parseCookies(request) {
  return Object.fromEntries((request.headers.cookie || '').split(';').map((part) => part.trim().split('=')) .filter(([key, value]) => key && value).map(([key, ...value]) => [key, decodeURIComponent(value.join('='))]));
}
function sessionUser(state, request) {
  const token = parseCookies(request).smsrelay_local_session;
  if (!token) return null;
  const session = state.sessions.find((item) => item.token === token && Date.parse(item.expiresAt) > Date.now());
  return session ? state.users.find((user) => user.id === session.userId) || null : null;
}
function setSession(response, token, maxAge = SESSION_TTL_MS / 1000) {
  response.setHeader('Set-Cookie', `smsrelay_local_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(maxAge)}`);
}
function send(response, status, body, headers = {}) {
  response.writeHead(status, { 'Cache-Control': 'no-store', ...headers });
  response.end(body);
}
function json(response, status, body) { send(response, status, JSON.stringify(body), { 'Content-Type': 'application/json; charset=utf-8' }); }
async function readJson(request) {
  let total = 0; const chunks = [];
  for await (const chunk of request) { total += chunk.length; if (total > MAX_BODY_BYTES) throw Object.assign(new Error('BODY_TOO_LARGE'), { status: 413 }); chunks.push(chunk); }
  if (!total) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw Object.assign(new Error('INVALID_JSON'), { status: 400 }); }
}
function text(value, max) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max ? value.trim() : null; }
function email(value) { const normalized = text(value, 254)?.toLowerCase(); return normalized && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) ? normalized : null; }
function sendError(response, status, code) { json(response, status, { error: code }); }
function deviceView(device) { return { id: device.id, name: device.name, code: device.code, status: device.status, claimedAt: device.claimedAt, lastSeenAt: device.lastSeenAt || null, hardware: 'ESP32 + SIM800C' }; }
function messageView(message) { return { id: message.id, to: message.to, text: message.text, status: message.status, createdAt: message.createdAt, delivery: 'not_connected_to_modem' }; }

async function sendSiteOtp(challengeId, phone, code) {
  if (!OTP_SECRET || !OTP_SENDER_URL || !OTP_SENDER_TOKEN) throw new Error('OTP_GATEWAY_UNAVAILABLE');
  const endpoint = new URL(OTP_SENDER_URL);
  if (endpoint.protocol !== 'http:' || endpoint.hostname !== '127.0.0.1' ||
      endpoint.pathname !== '/api/internal/site-otp' || endpoint.username || endpoint.password ||
      endpoint.search || endpoint.hash) throw new Error('OTP_GATEWAY_INVALID');
  const response = await fetch(endpoint, { method: 'POST', signal: AbortSignal.timeout(8000),
    headers: { authorization: `Bearer ${OTP_SENDER_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ requestId: challengeId, to: phone, message: `SMSRelay: ${code}` }),
  });
  if (!response.ok) throw new Error('OTP_GATEWAY_UNAVAILABLE');
}

async function readCard(request) {
  let total = 0;
  const chunks = [];
  for await (const chunk of request) {
    total += chunk.length;
    if (total > 5 * 1024 * 1024) throw Object.assign(new Error('CARD_TOO_LARGE'), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function api(request, response, pathname, state) {
  if (pathname === '/api/local/health' && request.method === 'GET') return json(response, 200, { mode: 'local-development', backend: true, productionConnected: false });
  const user = sessionUser(state, request);
  if (pathname === '/api/local/auth/phone/start' && request.method === 'POST') {
    const input = await readJson(request);
    const phone = normalizeIranianMobile(input.phone);
    if (!phone) return sendError(response, 400, 'INVALID_PHONE');
    if (OTP_SECRET.length < 32 || !OTP_SENDER_URL || !OTP_SENDER_TOKEN) return sendError(response, 503, 'OTP_GATEWAY_UNAVAILABLE');
    const recent = state.otpChallenges.filter((item) => item.phone === phone &&
      Date.parse(item.createdAt) > Date.now() - OTP_WINDOW_MS);
    if (recent.length >= OTP_MAX_PER_WINDOW ||
        recent.some((item) => Date.parse(item.createdAt) > Date.now() - OTP_COOLDOWN_MS)) {
      return sendError(response, 429, 'OTP_RATE_LIMITED');
    }
    const challengeId = randomUUID();
    const code = createOtpCode();
    const createdAt = now();
    const challenge = { id: challengeId, phone, digest: otpDigest(OTP_SECRET, challengeId, phone, code),
      createdAt, expiresAt: new Date(Date.now() + OTP_TTL_MS).toISOString(), guesses: 0, consumedAt: null };
    state.otpChallenges = state.otpChallenges.filter((item) => Date.parse(item.createdAt) > Date.now() - OTP_WINDOW_MS);
    state.otpChallenges.push(challenge);
    await writeState(state);
    try { await sendSiteOtp(challengeId, phone, code); }
    catch { return json(response, 503, { error: 'OTP_DELIVERY_UNCONFIRMED', challenge_id: challengeId,
      expires_at: challenge.expiresAt }); }
    return json(response, 202, { challenge_id: challengeId, expires_at: challenge.expiresAt, delivery: 'submitted_to_gateway' });
  }
  if (pathname === '/api/local/auth/phone/verify' && request.method === 'POST') {
    const input = await readJson(request);
    const phone = normalizeIranianMobile(input.phone);
    const code = typeof input.code === 'string' ? input.code.trim() : '';
    const challenge = state.otpChallenges.find((item) => item.id === input.challenge_id && item.phone === phone);
    if (!phone || !/^\d{6}$/.test(code) || !challenge || challenge.consumedAt ||
        Date.parse(challenge.expiresAt) <= Date.now() || challenge.guesses >= OTP_MAX_GUESSES) {
      return sendError(response, 400, 'OTP_INVALID_OR_EXPIRED');
    }
    challenge.guesses += 1;
    const actual = otpDigest(OTP_SECRET, challenge.id, phone, code);
    if (!verifyOtpDigest(challenge.digest, actual)) {
      await writeState(state);
      return sendError(response, 400, 'OTP_INVALID_OR_EXPIRED');
    }
    challenge.consumedAt = now();
    let account = state.users.find((item) => item.phone === phone);
    if (!account) {
      account = { id: id('usr'), phone, name: '', email: null, profileCompleted: false, createdAt: now() };
      state.users.push(account);
    }
    const token = randomBytes(32).toString('base64url');
    state.sessions.push({ token, userId: account.id, expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString() });
    await writeState(state);
    setSession(response, token);
    return json(response, 200, { user: publicUser(account), next: account.profileCompleted === false ? 'complete-profile' : 'dashboard' });
  }
  if (pathname === '/api/local/register' && request.method === 'POST') {
    const body = await readJson(request); const name = text(body.name, 120); const address = email(body.email); const password = text(body.password, 200);
    if (!name || !address || !password || password.length < 8) return sendError(response, 400, 'INVALID_ACCOUNT');
    if (state.users.some((item) => item.email === address)) return sendError(response, 409, 'EMAIL_IN_USE');
    const record = passwordRecord(password); const created = { id: id('usr'), name, email: address, ...record, createdAt: now() };
    state.users.push(created); const token = randomBytes(32).toString('base64url'); state.sessions.push({ token, userId: created.id, expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString() }); await writeState(state); setSession(response, token); return json(response, 201, { user: publicUser(created), mode: 'local-development' });
  }
  if (pathname === '/api/local/login' && request.method === 'POST') {
    const body = await readJson(request); const address = email(body.email); const password = text(body.password, 200); const found = state.users.find((item) => item.email === address);
    if (!found || !password || !verifyPassword(password, found)) return sendError(response, 401, 'INVALID_CREDENTIALS');
    const token = randomBytes(32).toString('base64url'); state.sessions = state.sessions.filter((item) => item.userId !== found.id || Date.parse(item.expiresAt) > Date.now()); state.sessions.push({ token, userId: found.id, expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString() }); await writeState(state); setSession(response, token); return json(response, 200, { user: publicUser(found), mode: 'local-development' });
  }
  if (pathname === '/api/local/logout' && request.method === 'POST') { const token = parseCookies(request).smsrelay_local_session; state.sessions = state.sessions.filter((item) => item.token !== token); await writeState(state); setSession(response, '', 0); return json(response, 200, { ok: true }); }
  if (!user) return sendError(response, 401, 'AUTH_REQUIRED');
  if (pathname === '/api/local/me' && request.method === 'GET') return json(response, 200, { user: publicUser(user), mode: 'local-development' });
  if (pathname === '/api/local/onboarding/profile' && request.method === 'PUT') {
    if (!user.phone) return sendError(response, 403, 'PHONE_AUTH_REQUIRED');
    const profile = validateProfile(await readJson(request));
    if (!profile) return sendError(response, 400, 'INVALID_PROFILE');
    user.profile = profile;
    user.name = `${profile.firstName} ${profile.lastName}`;
    user.profileCompleted = !!user.cardFile;
    await writeState(state);
    return json(response, 200, { user: publicUser(user) });
  }
  if (pathname === '/api/local/onboarding/card' && request.method === 'PUT') {
    if (!user.phone) return sendError(response, 403, 'PHONE_AUTH_REQUIRED');
    const bytes = await readCard(request);
    const ext = validateNationalCard(bytes, request.headers['content-type']);
    if (!ext) return sendError(response, 400, 'INVALID_CARD_IMAGE');
    await fs.mkdir(CARD_DIR, { recursive: true, mode: 0o700 });
    const filename = `${randomUUID()}.${ext}`;
    await fs.writeFile(join(CARD_DIR, filename), bytes, { flag: 'wx', mode: 0o600 });
    const previous = user.cardFile;
    user.cardFile = filename;
    user.profileCompleted = !!user.profile;
    try { await writeState(state); }
    catch (error) { user.cardFile = previous; await fs.unlink(join(CARD_DIR, filename)); throw error; }
    if (previous) await fs.unlink(join(CARD_DIR, previous)).catch(() => {});
    return json(response, 200, { user: publicUser(user) });
  }
  if (user.profileCompleted === false) return sendError(response, 403, 'PROFILE_REQUIRED');
  if (pathname === '/api/local/profile' && request.method === 'PUT') { const body = await readJson(request); const name = text(body.name, 120); const address = email(body.email); if (!name || !address) return sendError(response, 400, 'INVALID_PROFILE'); if (state.users.some((item) => item.email === address && item.id !== user.id)) return sendError(response, 409, 'EMAIL_IN_USE'); user.name = name; user.email = address; await writeState(state); return json(response, 200, { user: publicUser(user) }); }
  if (pathname === '/api/local/devices' && request.method === 'GET') return json(response, 200, { devices: state.devices.filter((item) => item.userId === user.id).map(deviceView), mode: 'local-development' });
  if (pathname === '/api/local/devices/claim' && request.method === 'POST') {
    const body = await readJson(request); const code = text(body.code, 64); const name = text(body.name, 120) || 'SMSRelay prototype'; if (!code || code.length < 6) return sendError(response, 400, 'INVALID_CLAIM_CODE');
    const existing = state.devices.find((item) => item.code === code); if (existing && existing.userId !== user.id) return sendError(response, 409, 'DEVICE_ALREADY_CLAIMED');
    const device = existing || { id: id('dev'), userId: user.id, code, name, status: 'pending_claim', claimedAt: now(), hardware: 'ESP32 + SIM800C' }; device.name = name; if (!existing) state.devices.push(device); await writeState(state); return json(response, 201, { device: deviceView(device), mode: 'local-development', cloudClaimConfirmed: false });
  }
  if (pathname === '/api/local/messages' && request.method === 'GET') return json(response, 200, { messages: state.messages.filter((item) => item.userId === user.id).map(messageView), mode: 'local-development' });
  if (pathname === '/api/local/messages' && request.method === 'POST') {
    const body = await readJson(request); const to = text(body.to, 32); const message = text(body.text, 512); if (!to || !message) return sendError(response, 400, 'INVALID_MESSAGE');
    const created = { id: id('msg'), userId: user.id, to, text: message, status: 'local_queued', createdAt: now() }; state.messages.push(created); await writeState(state); return json(response, 202, { message: messageView(created), mode: 'local-development', sentToModem: false });
  }
  if (pathname === '/api/local/api-keys' && request.method === 'POST') { const token = `local_${randomBytes(18).toString('hex')}`; state.apiKeys.push({ id: id('key'), userId: user.id, prefix: token.slice(0, 14), createdAt: now() }); await writeState(state); return json(response, 201, { key: token, mode: 'local-development', productionValid: false }); }
  return sendError(response, 404, 'NOT_FOUND');
}

async function staticFile(response, pathname) {
  let relative = pathname === '/' ? 'index.html' : pathname === '/app' ? 'app.html' : pathname.replace(/^\//, '');
  if (!PUBLIC_ASSETS.has(relative)) return sendError(response, 404, 'NOT_FOUND');
  const target = resolve(WEB_ROOT, normalize(relative));
  const root = resolve(WEB_ROOT);
  const separator = process.platform === 'win32' ? '\\' : '/';
  if (target !== root && !target.startsWith(`${root}${separator}`)) return sendError(response, 403, 'FORBIDDEN');
  try { const body = await fs.readFile(target); send(response, 200, body, { 'Content-Type': mime[extname(target).toLowerCase()] || 'application/octet-stream' }); }
  catch (error) { if (error.code === 'ENOENT') return sendError(response, 404, 'NOT_FOUND'); throw error; }
}

let apiQueue = Promise.resolve();
async function serializedApi(request, response, pathname) {
  const previous = apiQueue;
  let release;
  apiQueue = new Promise((resolveQueue) => { release = resolveQueue; });
  await previous;
  try { return await api(request, response, pathname, await readState()); }
  finally { release(); }
}

const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, `http://${request.headers.host || 'localhost'}`).pathname;
    if (pathname.startsWith('/api/local/') && !['GET', 'HEAD'].includes(request.method) && request.headers.origin) {
      const expected = `http://${HOST}:${PORT}`;
      if (request.headers.origin !== expected) return sendError(response, 403, 'ORIGIN_NOT_ALLOWED');
    }
    if (pathname.startsWith('/api/local/')) return await serializedApi(request, response, pathname);
    if (request.method !== 'GET' && request.method !== 'HEAD') return sendError(response, 405, 'METHOD_NOT_ALLOWED');
    return await staticFile(response, pathname);
  } catch (error) { return sendError(response, error.status || 500, error.status ? error.message : 'INTERNAL_ERROR'); }
});

server.listen(PORT, HOST, () => console.log(`SMSRelay local customer server: http://${HOST}:${PORT}/`));
process.on('SIGINT', () => server.close(() => process.exit(0)));
process.on('SIGTERM', () => server.close(() => process.exit(0)));
