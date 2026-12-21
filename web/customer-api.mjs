import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { phoneAuth, saveIdentity } from './production-phone-auth.mjs';
import { makeHumanChallenge } from './altcha-check.mjs';
import { bridgeAllowed, manageHandoff, redeemHandoff } from './handoff.mjs';

const PORT = Number(process.env.SMSRELAY_API_PORT || 8110);
const HOST = process.env.SMSRELAY_API_HOST || '127.0.0.1';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 32 * 1024;
const SMS_COMMAND_TTL_MS = 5 * 60 * 1000;
const DEVICE_ONLINE_WINDOW_MS = 90 * 1000;
const DEVICE_UID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const allowedOrigins = new Set((process.env.SMSRELAY_ALLOWED_ORIGINS || 'https://smsrelay.ir,https://app.smsrelay.ir').split(',').map((item) => item.trim()).filter(Boolean));

const pool = new Pool({
  host: process.env.SMSRELAY_DB_HOST || '127.0.0.1',
  port: Number(process.env.SMSRELAY_DB_PORT || 5432),
  database: process.env.SMSRELAY_DB_NAME || 'smsrelay',
  user: process.env.SMSRELAY_DB_USER || 'smsrelay_api',
  password: process.env.SMSRELAY_DB_PASSWORD,
  max: Number(process.env.SMSRELAY_DB_POOL_SIZE || 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ssl: process.env.SMSRELAY_DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
});

function send(response, status, body, headers = {}) {
  response.writeHead(status, { 'Cache-Control': 'no-store', ...headers }); response.end(body);
}
function json(response, status, body, headers = {}) { send(response, status, JSON.stringify(body), { 'Content-Type': 'application/json; charset=utf-8', ...headers }); }
function error(response, status, code) { return json(response, status, { error: code }); }
function idempotentSlug(value) { return String(value || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'workspace'; }
function randomId(prefix) { return `${prefix}_${randomBytes(12).toString('hex')}`; }
function sha256(value) { return createHash('sha256').update(value).digest(); }
function passwordHash(password) { const salt = randomBytes(16); const derived = scryptSync(password, salt, 32, { N: 16_384, r: 8, p: 1 }); return `scrypt$N=16384,r=8,p=1$${salt.toString('base64url')}$${derived.toString('base64url')}`; }
function verifyPassword(password, encoded) {
  const [, params, saltText, hashText] = String(encoded || '').split('$');
  if (params !== 'N=16384,r=8,p=1' || !saltText || !hashText) return false;
  try { const actual = scryptSync(password, Buffer.from(saltText, 'base64url'), 32, { N: 16_384, r: 8, p: 1 }); const expected = Buffer.from(hashText, 'base64url'); return actual.length === expected.length && timingSafeEqual(actual, expected); } catch { return false; }
}
function normalizeDigits(value) { return String(value || '').replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))); }
function normalizeRecipient(value) {
  const input = normalizeDigits(value).replace(/[\s()-]/g, '');
  if (/^09\d{9}$/.test(input)) return `+98${input.slice(1)}`;
  if (/^989\d{9}$/.test(input)) return `+${input}`;
  if (/^\+989\d{9}$/.test(input)) return input;
  if (/^00989\d{9}$/.test(input)) return `+${input.slice(2)}`;
  if (/^\+[1-9]\d{7,14}$/.test(input)) return input;
  return null;
}
function validDeviceUid(value) { return typeof value === 'string' && DEVICE_UID_RE.test(value); }
function validSmsBody(value) {
  return typeof value === 'string' && value.trim().length > 0 &&
    Buffer.byteLength(value, 'utf8') <= 512 && !value.includes('\0') &&
    !Array.from(value).some((character) => character.codePointAt(0) > 0xffff);
}
function publicUser(user, membership) { return { id: user.id, email: user.email, phone: user.phone || null, profile_complete: user.profile_completed !== false, name: user.display_name, organization: membership ? { id: membership.organization_id, role: membership.role } : null }; }
function cookies(request) { return Object.fromEntries((request.headers.cookie || '').split(';').map((item) => item.trim().split('=')) .filter(([key, value]) => key && value).map(([key, ...value]) => [key, decodeURIComponent(value.join('='))])); }
function setSessionCookie(response, token, maxAge = SESSION_TTL_MS / 1000) {
  const domain = process.env.SMSRELAY_COOKIE_DOMAIN ? `; Domain=${process.env.SMSRELAY_COOKIE_DOMAIN}` : '';
  const secure = process.env.SMSRELAY_COOKIE_SECURE === 'false' ? '' : '; Secure';
  response.setHeader('Set-Cookie', `smsrelay_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(maxAge)}${secure}${domain}`);
}
async function body(request) {
  const chunks = []; let size = 0;
  for await (const chunk of request) { size += chunk.length; if (size > MAX_BODY_BYTES) throw Object.assign(new Error('BODY_TOO_LARGE'), { status: 413 }); chunks.push(chunk); }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw Object.assign(new Error('INVALID_JSON'), { status: 400 }); }
}
function string(value, max) { return typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : null; }
function email(value) { const normalized = string(value, 254)?.toLowerCase(); return normalized && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) ? normalized : null; }
function cors(request, response) {
  const origin = request.headers.origin;
  if (origin && allowedOrigins.has(origin)) { response.setHeader('Access-Control-Allow-Origin', origin); response.setHeader('Access-Control-Allow-Credentials', 'true'); response.setHeader('Vary', 'Origin'); }
  return !origin || allowedOrigins.has(origin);
}
async function resolveSendKey(header) {
  const match = /^Bearer (smsr_live_[A-Za-z0-9_-]{32})$/.exec(header);
  if (!match) return null;
  const digest = sha256(match[1]);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.request_key_hash',$1,true)", [digest.toString('hex')]);
    const key = (await client.query(`SELECT created_by,organization_id,device_id,follows_site_device FROM app.api_keys
      WHERE key_hash=$1 AND revoked_at IS NULL AND scopes ? 'messages:write'`, [digest])).rows[0];
    if (!key?.created_by || (key.follows_site_device && !key.device_id)) return null;
    await client.query("SELECT set_config('app.user_id',$1,true)", [key.created_by]);
    const member = (await client.query(`SELECT m.organization_id,m.role FROM app.organization_members m
      JOIN app.users u ON u.id=m.user_id WHERE m.user_id=$1 AND m.organization_id=$2
      AND u.disabled_at IS NULL AND u.profile_completed IS TRUE`, [key.created_by,key.organization_id])).rows[0];
    return member ? { user:{ id:key.created_by }, membership:member, digest, deviceId:key.device_id, siteDeviceKey:key.follows_site_device } : null;
  } finally { await client.query('ROLLBACK').catch(() => {}); client.release(); }
}
async function resolveSession(request) {
  const token = cookies(request).smsrelay_session; if (!token) return null;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query('SELECT s.user_id, s.expires_at, u.id, u.email, u.display_name, u.disabled_at, u.phone, u.profile_completed FROM app.sessions s JOIN app.users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>now()', [sha256(token)]);
    if (!result.rowCount || result.rows[0].disabled_at) { await client.query('ROLLBACK'); return null; }
    const user = result.rows[0]; await client.query("SELECT set_config('app.user_id',$1,true)", [user.user_id]);
    const membership = await client.query('SELECT organization_id, role FROM app.organization_members WHERE user_id=$1 ORDER BY created_at LIMIT 1', [user.user_id]);
    await client.query('UPDATE app.sessions SET last_seen_at=now() WHERE token_hash=$1', [sha256(token)]); await client.query('COMMIT');
    return { token, user, membership: membership.rows[0] || null };
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; } finally { client.release(); }
}
async function transaction(auth, callback) {
  if (!auth?.membership) throw Object.assign(new Error('AUTH_REQUIRED'), { status: 401 });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.user_id',$1,true), set_config('app.org_id',$2,true)", [auth.user.id, auth.membership.organization_id]);
    const result = await callback(client);
    await client.query('COMMIT'); return result;
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; } finally { client.release(); }
}
async function createSession(client, userId) { const token = randomBytes(32).toString('base64url'); await client.query('INSERT INTO app.sessions(user_id,token_hash,expires_at) VALUES($1,$2,$3)', [userId, sha256(token), new Date(Date.now() + SESSION_TTL_MS)]); return token; }
function authPayload(auth) { return { user: publicUser(auth.user, auth.membership), mode: 'production' }; }

async function handle(request, response) {
  if (!cors(request, response)) return error(response, 403, 'ORIGIN_NOT_ALLOWED');
  if (request.method === 'OPTIONS') { response.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS'); response.setHeader('Access-Control-Allow-Headers', 'content-type'); return send(response, 204, ''); }
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path === '/api/internal/site-device-binding' && request.method === 'POST') {
    if (!bridgeAllowed(request, process.env.SMSRELAY_SITE_OTP_TOKEN)) return error(response,403,'FORBIDDEN');
    const input = await body(request);
    if (typeof input.deviceUid !== 'string' || (input.deviceUid && !/^esp32-[a-f0-9]{12}$/.test(input.deviceUid)))
      return error(response,400,'INVALID_DEVICE');
    const bound = (await pool.query('SELECT app.bind_site_device($1) AS ok',[input.deviceUid])).rows[0]?.ok;
    return bound ? json(response,200,{ok:true}) : error(response,409,'DEVICE_NOT_AVAILABLE');
  }
  if (path === '/api/internal/site-device-grants' && request.method === 'POST') {
    if (!bridgeAllowed(request, process.env.SMSRELAY_SITE_OTP_TOKEN)) return error(response,403,'FORBIDDEN');
    return json(response,200,{grants:(await pool.query('SELECT * FROM app.site_grant_list()')).rows});
  }
  if (path === '/api/internal/device-share' && request.method === 'POST') {
    if (!bridgeAllowed(request, process.env.SMSRELAY_SITE_OTP_TOKEN)) return error(response,403,'FORBIDDEN');
    const input = await body(request);
    if (!['grant','revoke'].includes(input.action) ||
        (input.action === 'grant' && (!/^esp32-[a-f0-9]{12}$/.test(input.deviceUid || '') || !/^\+989\d{9}$/.test(input.phone || ''))) ||
        (input.action === 'revoke' && !UUID_RE.test(input.organizationId || '')))
      return error(response,400,'INVALID_SHARE');
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query('SELECT singleton FROM app.site_device_binding WHERE singleton FOR SHARE');
      if (input.action === 'revoke') {
        const revoked = await c.query('UPDATE app.site_device_grants SET revoked_at=now() WHERE organization_id=$1 AND revoked_at IS NULL',[input.organizationId]);
        if (!revoked.rowCount) { await c.query('ROLLBACK'); return error(response,404,'SHARE_NOT_FOUND'); }
        await c.query("SELECT set_config('app.org_id',$1,true)",[input.organizationId]);
        await c.query('UPDATE app.api_keys SET revoked_at=now() WHERE organization_id=$1 AND follows_site_device AND revoked_at IS NULL',[input.organizationId]);
        await c.query(`WITH stopped AS (
          UPDATE app.outbox_events e SET status='dead_letter',last_error='SHARE_REVOKED'
          FROM app.messages m JOIN app.devices d ON d.id=m.device_id
          WHERE e.aggregate_type='message' AND e.aggregate_id=m.id AND e.organization_id=$1
            AND m.organization_id=$1 AND m.organization_id IS DISTINCT FROM d.organization_id
            AND m.device_id=(SELECT device_id FROM app.site_device_binding WHERE singleton)
            AND e.status='pending' AND m.status='queued' RETURNING m.id
        ) UPDATE app.messages SET status='cancelled',error_code='SHARE_REVOKED',completed_at=now(),updated_at=now()
          WHERE id IN (SELECT id FROM stopped) AND status='queued'`,[input.organizationId]);
        await c.query('COMMIT');
        return json(response,200,{ok:true});
      }
      await c.query("SELECT set_config('app.device_uid',$1,true)",[input.deviceUid]);
      const target = (await c.query(`SELECT d.id,d.organization_id AS owner_id,app.share_target_org($2) AS organization_id FROM app.devices d
        WHERE d.device_uid=$1 AND d.revoked_at IS NULL AND d.status IN ('online','offline')
          AND EXISTS(SELECT 1 FROM app.site_device_binding b WHERE b.device_id=d.id)
          AND app.share_target_org($2) IS NOT NULL`,[input.deviceUid,input.phone])).rows[0];
      if (!target) { await c.query('ROLLBACK'); return error(response,404,'ACCOUNT_OR_DEVICE_NOT_FOUND'); }
      if (target.owner_id === target.organization_id) { await c.query('ROLLBACK'); return error(response,409,'ALREADY_OWNER'); }
      await c.query(`INSERT INTO app.site_device_grants(organization_id)
        VALUES($1) ON CONFLICT(organization_id) DO UPDATE SET revoked_at=NULL`,[target.organization_id]);
      await c.query('COMMIT');
      return json(response,200,{ok:true});
    } finally { await c.query('ROLLBACK').catch(()=>{}); c.release(); }
  }
  if (path === '/api/internal/handoff' && request.method === 'POST') {
    if (!bridgeAllowed(request, process.env.SMSRELAY_SITE_OTP_TOKEN)) return error(response,403,'FORBIDDEN');
    const result = await manageHandoff(pool,await body(request));
    return json(response,result.error ? 409 : 200,result);
  }
  if (!path.startsWith('/api/v1/')) return error(response, 404, 'NOT_FOUND');
  if (path === '/api/v1/auth/altcha-challenge' && request.method === 'GET') {
    if ((process.env.SMSRELAY_PHONE_OTP_SECRET || '').length < 32) return error(response,503,'HUMAN_CHECK_UNAVAILABLE');
    return json(response,200,await makeHumanChallenge(process.env.SMSRELAY_PHONE_OTP_SECRET));
  }
  if (['/api/v1/auth/phone/start','/api/v1/auth/phone/verify'].includes(path) && request.method === 'POST')
    return phoneAuth(request,response,path,{pool,body,json,error,createSession,setSessionCookie,resolveSession});
  if (path === '/api/v1/health' && request.method === 'GET') { await pool.query('SELECT 1'); return json(response, 200, { ok: true, service: 'smsrelay-api', database: 'ready' }); }
  if (path === '/api/v1/device/hello' && request.method === 'POST') {
    const input = await body(request); const deviceUid = string(input.device_uid, 128);
    const authorization = request.headers.authorization || '';
    const match = /^Bearer ([a-fA-F0-9]{64})$/.exec(authorization);
    if (!validDeviceUid(deviceUid) || !match) return error(response, 401, 'DEVICE_AUTH_FAILED');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.device_uid',$1,true)", [deviceUid]);
      const credential = (await client.query(`SELECT d.id,d.organization_id,d.status FROM app.devices d JOIN app.device_credentials c ON c.device_id=d.id WHERE d.device_uid=$1 AND d.revoked_at IS NULL AND d.status NOT IN ('revoked','quarantined') AND c.credential_type='bootstrap_token' AND c.credential_hash=$2 AND c.revoked_at IS NULL AND (c.expires_at IS NULL OR c.expires_at>now())`, [deviceUid, sha256(match[1])])).rows[0];
      if (!credential) { await client.query('ROLLBACK'); return error(response, 401, 'DEVICE_AUTH_FAILED'); }
      const device = (await client.query(`UPDATE app.devices SET last_seen_at=now(),updated_at=now(),status=CASE WHEN organization_id IS NULL THEN 'unclaimed' ELSE 'online' END,firmware_version=COALESCE(NULLIF($2,''),firmware_version) WHERE id=$1 RETURNING device_uid,status,organization_id`, [credential.id, string(input.firmware_version, 48) || null])).rows[0];
      await client.query('COMMIT');
      const ownership = device.organization_id ? 'claimed' : 'unclaimed';
      return json(response, 200, { accepted: true, device_uid: device.device_uid, status: device.status, ownership, firmware_version: string(input.firmware_version, 48) || null });
    } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; }
    finally { client.release(); }
  }
  if (path === '/api/v1/auth/register' && request.method === 'POST') {
    return error(response, 403, 'PHONE_REGISTRATION_REQUIRED');
    const input = await body(request); const name = string(input.name, 160); const address = email(input.email); const password = string(input.password, 200);
    if (!name || !address || !password || password.length < 12) return error(response, 400, 'INVALID_ACCOUNT');
    const client = await pool.connect();
    try { await client.query('BEGIN'); const user = (await client.query('INSERT INTO app.users(email,display_name,password_hash) VALUES($1,$2,$3) RETURNING id,email,display_name', [address, name, passwordHash(password)])).rows[0]; await client.query("SELECT set_config('app.user_id',$1,true)", [user.id]); const slug = `${idempotentSlug(name)}-${randomBytes(3).toString('hex')}`; const org = (await client.query('INSERT INTO app.organizations(name,slug) VALUES($1,$2) RETURNING id', [name, slug])).rows[0]; await client.query("SELECT set_config('app.org_id',$1,true)", [org.id]); await client.query('INSERT INTO app.organization_members(organization_id,user_id,role) VALUES($1,$2,$3)', [org.id, user.id, 'owner']); const token = await createSession(client, user.id); await client.query('COMMIT'); setSessionCookie(response, token); return json(response, 201, { user: publicUser(user, { organization_id: org.id, role: 'owner' }), mode: 'production' }); }
    catch (err) { await client.query('ROLLBACK').catch(() => {}); if (err.code === '23505') return error(response, 409, 'EMAIL_IN_USE'); throw err; } finally { client.release(); }
  }
  if (path === '/api/v1/auth/login' && request.method === 'POST') {
    const input = await body(request); const address = email(input.email); const password = string(input.password, 200); const result = await pool.query('SELECT id,email,display_name,password_hash,disabled_at FROM app.users WHERE lower(email)=$1', [address || '']); const user = result.rows[0];
    if (!user || user.disabled_at || !password || !verifyPassword(password, user.password_hash)) return error(response, 401, 'INVALID_CREDENTIALS');
    const client = await pool.connect(); try { await client.query('BEGIN'); await client.query("SELECT set_config('app.user_id',$1,true)", [user.id]); const membership = (await client.query('SELECT organization_id,role FROM app.organization_members WHERE user_id=$1 ORDER BY created_at LIMIT 1', [user.id])).rows[0]; if (!membership) { await client.query('ROLLBACK'); return error(response, 403, 'NO_ORGANIZATION'); } const token = await createSession(client, user.id); await client.query('COMMIT'); setSessionCookie(response, token); return json(response, 200, { user: publicUser(user, membership), mode: 'production' }); } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; } finally { client.release(); }
  }
  const usingKey = request.headers.authorization !== undefined;
  if (usingKey && !(path === '/api/v1/messages' && request.method === 'POST'))
    return error(response,403,'KEY_SCOPE_FORBIDDEN');
  const auth = usingKey ? await resolveSendKey(request.headers.authorization) : await resolveSession(request);
  if (path === '/api/v1/auth/logout' && request.method === 'POST') { if (auth) { await pool.query('UPDATE app.sessions SET revoked_at=now() WHERE token_hash=$1', [sha256(auth.token)]); } setSessionCookie(response, '', 0); return json(response, 200, { ok: true }); }
  if (path === '/api/v1/auth/me' && request.method === 'GET') { if (!auth) return error(response, 401, 'AUTH_REQUIRED'); return json(response, 200, authPayload(auth)); }
  if (!auth) return error(response, 401, 'AUTH_REQUIRED');
  if (['/api/v1/onboarding/profile'].includes(path) && request.method === 'PUT')
    return saveIdentity(request,response,path,auth,{pool,body,json,error});
  if (auth.user.profile_completed === false) return error(response,403,'PROFILE_REQUIRED');
  if (path === '/api/v1/profile' && request.method === 'PUT') {
    const input = await body(request); const name = string(input.name, 160); const address = email(input.email);
    if (!name || !address) return error(response, 400, 'INVALID_PROFILE');
    try {
      const user = await transaction(auth, (client) => client.query('UPDATE app.users SET display_name=$1,email=$2,updated_at=now() WHERE id=$3 RETURNING id,email,display_name', [name, address, auth.user.id]).then((result) => result.rows[0]));
      return json(response, 200, { user: publicUser(user, auth.membership), mode: 'production' });
    } catch (err) { if (err.code === '23505') return error(response, 409, 'EMAIL_IN_USE'); throw err; }
  }
  if (path === '/api/v1/devices' && request.method === 'GET') return json(response, 200, { devices: await transaction(auth, (client) => client.query(`SELECT id,device_uid,name,status,hardware_model,firmware_version,last_seen_at,claimed_at FROM app.devices d
    WHERE organization_id=$1 OR app.has_site_device_access(d.id,$1) ORDER BY created_at DESC`, [auth.membership.organization_id]).then((r) => r.rows)), mode: 'production' });
  if (path === '/api/v1/devices/ping' && request.method === 'POST') {
    if (!['owner', 'admin', 'operator'].includes(auth.membership.role)) return error(response, 403, 'ROLE_FORBIDDEN');
    const input = await body(request); const deviceId = string(input.device_id, 64);
    if (!deviceId) return error(response, 400, 'INVALID_DEVICE');
    const commandId = randomUUID();
    const expiresAt = new Date(Date.now() + SMS_COMMAND_TTL_MS);
    const result = await transaction(auth, async (client) => {
      const device = (await client.query(`
        SELECT id,device_uid,status,last_seen_at FROM app.devices d
        WHERE id=$1 AND revoked_at IS NULL AND (organization_id=$2 OR app.has_site_device_access(d.id,$2))
      `, [deviceId, auth.membership.organization_id])).rows[0];
      if (!device || device.status !== 'online' || !device.last_seen_at ||
          Date.now() - new Date(device.last_seen_at).getTime() > DEVICE_ONLINE_WINDOW_MS) {
        throw Object.assign(new Error('DEVICE_NOT_ONLINE'), { status: 409 });
      }
      const recentPing = (await client.query(`
        SELECT id FROM app.outbox_events
        WHERE aggregate_type='device' AND aggregate_id=$1 AND event_type='device.ping'
          AND created_at > now() - interval '30 seconds'
        LIMIT 1
      `, [device.id])).rows[0];
      if (recentPing) throw Object.assign(new Error('PING_RATE_LIMITED'), { status: 429 });
      const expiresUnix = Math.floor(expiresAt.getTime() / 1000);
      const payload = { version: 1, command_id: commandId, type: 'device.ping', expires_at: expiresUnix };
      await client.query(`
        INSERT INTO app.outbox_events(id,organization_id,aggregate_type,aggregate_id,event_type,topic,payload)
        VALUES($1,$2,'device',$3,'device.ping',$4,$5)
      `, [commandId, auth.membership.organization_id, device.id,
        `smsrelay/v1/devices/${device.device_uid}/commands`, payload]);
      return { command_id: commandId, status: 'queued', expires_at: expiresAt.toISOString() };
    });
    return json(response, 202, { ...result, mode: 'production', device_received: false });
  }
  if (path === '/api/v1/devices/ping-status' && request.method === 'GET') {
    const url = new URL(request.url, 'http://localhost');
    const commandId = url.searchParams.get('command_id') || '';
    const deviceId = url.searchParams.get('device_id') || '';
    if (!UUID_RE.test(commandId) || !UUID_RE.test(deviceId)) return error(response, 400, 'INVALID_COMMAND');
    const status = await transaction(auth, async (client) => (await client.query(`
      SELECT e.status,
        app.shared_ping_received(e.id,d.id) AS device_received
      FROM app.outbox_events e
      JOIN app.devices d ON d.id=e.aggregate_id
      WHERE e.id=$1 AND e.aggregate_id=$2 AND e.aggregate_type='device'
        AND e.event_type='device.ping' AND e.organization_id=$3
    `, [commandId, deviceId, auth.membership.organization_id])).rows[0]);
    if (!status) return error(response, 404, 'COMMAND_NOT_FOUND');
    return json(response, 200, {
      command_id: commandId,
      status: status.device_received ? 'pong' : status.status === 'dead_letter' ? 'unknown' : status.status,
      device_received: Boolean(status.device_received),
    });
  }
  if (path === '/api/v1/devices/claim' && request.method === 'POST') {
    const input = await body(request); const deviceUid = string(input.device_uid, 128); const code = string(input.claim_code, 256); const name = string(input.name, 120) || 'SMSRelay device'; if (!validDeviceUid(deviceUid) || !code) return error(response, 400, 'INVALID_CLAIM');
    const device = await transaction(auth, async (client) => { const assigned = await redeemHandoff(client,deviceUid,code,auth.membership.organization_id,name);
      if (assigned) return assigned;
      const claim = (await client.query('SELECT c.id,c.device_id,d.device_uid FROM app.device_claims c JOIN app.devices d ON d.id=c.device_id WHERE d.device_uid=$1 AND d.organization_id IS NULL AND d.handoff_hash IS NULL AND d.revoked_at IS NULL AND d.status=\'unclaimed\' AND c.code_hash=$2 AND c.expires_at>now() AND c.consumed_at IS NULL FOR UPDATE', [deviceUid, sha256(code)])).rows[0]; if (!claim) throw Object.assign(new Error('CLAIM_INVALID_OR_EXPIRED'), { status: 400 }); await client.query('UPDATE app.device_claims SET consumed_at=now() WHERE id=$1', [claim.id]); return (await client.query("UPDATE app.devices SET organization_id=$1,name=$2,status='claim_pending',claimed_at=now(),updated_at=now() WHERE id=$3 RETURNING id,device_uid,name,status,hardware_model,firmware_version,last_seen_at,claimed_at", [auth.membership.organization_id, name, claim.device_id])).rows[0]; });
    return json(response, 201, { device, mode: 'production' });
  }
  if (path === '/api/v1/messages' && request.method === 'GET') return json(response, 200, { messages: await transaction(auth, (client) => client.query('SELECT id,device_id,recipient_e164,body,encoding,status,error_code,created_at,updated_at FROM app.messages WHERE organization_id=$1 ORDER BY created_at DESC LIMIT 100', [auth.membership.organization_id]).then((r) => r.rows)), mode: 'production' });
  if (path === '/api/v1/messages' && request.method === 'POST') {
    if (!['owner', 'admin', 'operator'].includes(auth.membership.role)) return error(response, 403, 'ROLE_FORBIDDEN');
    const input = await body(request);
    const key = string(input.idempotency_key, 160);
    const recipient = normalizeRecipient(input.to || input.recipient_e164);
    const message = string(input.text || input.body, 512);
    // A device-scoped key already identifies its device. Site keys always follow
    // the current main device, even if an older device ID was supplied.
    const deviceId = auth.siteDeviceKey ? auth.deviceId :
      input.device_id == null ? auth.deviceId : string(input.device_id, 64);
    if (!key || key.length < 8 || !recipient || !validSmsBody(message) || !deviceId)
      return error(response, 400, 'INVALID_MESSAGE');
    if (!UUID_RE.test(deviceId)) return error(response,400,'INVALID_DEVICE');
    if (auth.deviceId && auth.deviceId !== deviceId) return error(response,403,'DEVICE_SCOPE_FORBIDDEN');
    const created = await transaction(auth, async (client) => {
      if (auth.digest) {
        const checked = await client.query(`UPDATE app.api_keys SET last_used_at=now()
          WHERE key_hash=$1 AND organization_id=$2 AND revoked_at IS NULL AND scopes ? 'messages:write'
            AND (NOT follows_site_device OR device_id=$3)`,
          [auth.digest,auth.membership.organization_id,deviceId]);
        if (!checked.rowCount) throw Object.assign(new Error('AUTH_REQUIRED'), { status:401 });
      }
      const device = (await client.query(`SELECT id,device_uid,status FROM app.devices d WHERE id=$1 AND
        (organization_id=$2 OR app.has_site_device_access(d.id,$2))`, [deviceId, auth.membership.organization_id])).rows[0];
      if (!device || ['revoked', 'quarantined', 'claim_pending'].includes(device.status) || !validDeviceUid(device.device_uid)) throw Object.assign(new Error('DEVICE_NOT_AVAILABLE'), { status: 409 });
      const expiresAt = new Date(Date.now() + SMS_COMMAND_TTL_MS);
      const row = (await client.query("INSERT INTO app.messages(organization_id,device_id,created_by,idempotency_key,recipient_e164,body,status,expires_at) VALUES($1,$2,$3,$4,$5,$6,'queued',$7) ON CONFLICT (organization_id,idempotency_key) DO NOTHING RETURNING id,device_id,recipient_e164,body,encoding,status,created_at,updated_at,expires_at", [auth.membership.organization_id, device.id, auth.user.id, key, recipient, message, expiresAt])).rows[0];
      if (!row) {
        const existing = (await client.query('SELECT id,status,device_id,recipient_e164,body FROM app.messages WHERE organization_id=$1 AND idempotency_key=$2', [auth.membership.organization_id, key])).rows[0];
        if (!existing || existing.device_id !== device.id || existing.recipient_e164 !== recipient || existing.body !== message) {
          throw Object.assign(new Error('IDEMPOTENCY_CONFLICT'), { status: 409 });
        }
        return { existing: true, message: existing };
      }
      const payload = { version: 1, command_id: row.id, type: 'sms.send', to: recipient, text: message, expires_at: Math.floor(expiresAt.getTime() / 1000) };
      await client.query('INSERT INTO app.outbox_events(organization_id,aggregate_type,aggregate_id,event_type,topic,payload) VALUES($1,$2,$3,$4,$5,$6)', [auth.membership.organization_id, 'message', row.id, 'message.created', `smsrelay/v1/devices/${device.device_uid}/commands`, payload]);
      return { existing: false, message: row };
    });
    return json(response, created.existing ? 200 : 202, { ...created, mode: 'production', dispatched: false });
  }
  if (path === '/api/v1/api-keys' && request.method === 'GET') {
    const keys = await transaction(auth,c=>c.query('SELECT id,name,key_prefix,device_id,created_at,last_used_at,revoked_at FROM app.api_keys WHERE organization_id=$1 ORDER BY created_at DESC',[auth.membership.organization_id]).then(r=>r.rows));
    return json(response,200,{keys});
  }
  if (path === '/api/v1/api-keys/revoke' && request.method === 'POST') {
    if (!['owner','admin'].includes(auth.membership.role)) return error(response,403,'ROLE_FORBIDDEN');
    const input = await body(request);
    if (!UUID_RE.test(input.id || '')) return error(response,400,'INVALID_KEY');
    const count = await transaction(auth,c=>c.query('UPDATE app.api_keys SET revoked_at=now() WHERE id=$1 AND organization_id=$2 AND revoked_at IS NULL',[input.id,auth.membership.organization_id]).then(r=>r.rowCount));
    return count ? json(response,200,{ok:true}) : error(response,404,'KEY_NOT_FOUND');
  }
  if (path === '/api/v1/api-keys' && request.method === 'POST') {
    if (!['owner','admin'].includes(auth.membership.role)) return error(response,403,'ROLE_FORBIDDEN');
    const input = await body(request);
    const name = string(input.name,120), deviceId = string(input.device_id,64);
    if (!name || !UUID_RE.test(deviceId || '')) return error(response,400,'INVALID_KEY');
    const raw = `smsr_live_${randomBytes(24).toString('base64url')}`;
    const row = await transaction(auth,async c=>{
      const device = (await c.query(`SELECT id,organization_id FROM app.devices d WHERE id=$1 AND revoked_at IS NULL AND status IN ('online','offline')
        AND (organization_id=$2 OR app.has_site_device_access(d.id,$2))`,[deviceId,auth.membership.organization_id])).rows[0];
      if (!device) throw Object.assign(new Error('DEVICE_NOT_AVAILABLE'),{status:409});
      return (await c.query('INSERT INTO app.api_keys(organization_id,created_by,name,key_prefix,key_hash,device_id,follows_site_device) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,name,key_prefix,device_id,created_at',[auth.membership.organization_id,auth.user.id,name,raw.slice(0,16),sha256(raw),deviceId,device.organization_id !== auth.membership.organization_id])).rows[0];
    });
    return json(response,201,{key:raw,metadata:row});
  }
  return error(response, 404, 'NOT_FOUND');
}

const server = createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff'); response.setHeader('Referrer-Policy', 'same-origin'); response.setHeader('X-Frame-Options', 'DENY');
  try { await handle(request, response); } catch (err) { console.error(`[smsrelay-api] request_failed code=${String(err.code || err.message || 'INTERNAL').replace(/[^A-Z0-9_:-]/gi, '')}`); if (!response.headersSent) error(response, err.status || 500, err.status ? err.message : 'INTERNAL_ERROR'); }
});

export { pool, server, handle, passwordHash, verifyPassword, normalizeRecipient, validDeviceUid, validSmsBody };

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  pool.query('SELECT 1').then(() => server.listen(PORT, HOST, () => console.log(`[smsrelay-api] listening=${HOST}:${PORT}`))).catch((err) => { console.error('[smsrelay-api] startup_failed=DATABASE_UNAVAILABLE'); process.exitCode = 1; });
}
