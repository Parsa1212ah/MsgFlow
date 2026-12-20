import { randomUUID, randomBytes } from 'node:crypto';
import { checkHumanPayload } from './altcha-check.mjs';
import { validOtpMinutes } from './otp-policy.mjs';
import { createOtpCode, normalizeIranianMobile, otpDigest, verifyOtpDigest, validateProfile,
  OTP_MAX_GUESSES } from './phone-onboarding.mjs';

export async function phoneAuth(request, response, path, deps) {
  const { pool, body, json, error, createSession, setSessionCookie, resolveSession } = deps;
  const secret = process.env.SMSRELAY_PHONE_OTP_SECRET || '';
  if (path === '/api/v1/auth/phone/start' && request.method === 'POST') {
    const input = await body(request);
    const phone = normalizeIranianMobile(input.phone);
    if (!phone) return error(response, 400, 'INVALID_PHONE');
    const humanSignature = await checkHumanPayload(input.altcha, secret);
    if (!humanSignature) return error(response,403,'HUMAN_CHECK_FAILED');
    let endpoint;
    try { endpoint = new URL(process.env.SMSRELAY_PHONE_OTP_URL); } catch { return error(response, 503, 'OTP_GATEWAY_UNAVAILABLE'); }
    const token = process.env.SMSRELAY_SITE_OTP_TOKEN;
    if (secret.length < 32 || !token || endpoint.protocol !== 'http:' || endpoint.hostname !== '127.0.0.1' ||
        endpoint.pathname !== '/api/internal/site-otp' || endpoint.search || endpoint.hash || endpoint.username || endpoint.password)
      return error(response, 503, 'OTP_GATEWAY_UNAVAILABLE');
    let minutes;
    try {
      const policy = await fetch(new URL('/api/internal/otp-policy', endpoint), {
        headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(3000) });
      if (!policy.ok) throw new Error('POLICY_UNAVAILABLE');
      minutes = (await policy.json()).minutes;
      if (!validOtpMinutes(minutes)) throw new Error('INVALID_POLICY');
    } catch { return error(response, 503, 'OTP_GATEWAY_UNAVAILABLE'); }
    const expiresAt = Date.now() + minutes * 60_000;
    const id = randomUUID(), code = createOtpCode();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended('smsrelay-otp-global',0))");
      const global = (await client.query("SELECT count(*)::int AS count, greatest(1,ceil(extract(epoch from (min(created_at)+interval '1 hour'-now()))))::int AS retry_after FROM app.phone_challenges WHERE created_at>now()-interval '1 hour'")).rows[0];
      if (global.count >= 100) { await client.query('ROLLBACK'); return json(response,429,{ error:'OTP_RATE_LIMITED', retry_after:global.retry_after, scope:'global' }); }
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [phone]);
      const recent = (await client.query("SELECT greatest(0,coalesce(ceil(extract(epoch from (max(created_at)+interval '60 seconds'-now()))),0))::int AS retry_after FROM app.phone_challenges WHERE phone=$1 AND created_at>now()-interval '60 seconds'", [phone])).rows[0];
      if (recent.retry_after > 0) { await client.query('ROLLBACK'); return json(response,429,{ error:'OTP_RATE_LIMITED', retry_after:recent.retry_after, scope:'phone' }); }
      const used = await client.query("INSERT INTO app.altcha_used(signature,expires_at) VALUES($1,now()+interval '3 minutes') ON CONFLICT DO NOTHING RETURNING signature",[humanSignature]);
      if (!used.rowCount) { await client.query('ROLLBACK'); return error(response,403,'HUMAN_CHECK_FAILED'); }
      await client.query('DELETE FROM app.altcha_used WHERE expires_at < now()');
      await client.query("INSERT INTO app.phone_challenges(id,phone,digest,expires_at) VALUES($1,$2,$3,$4)", [id, phone, otpDigest(secret,id,phone,code), new Date(expiresAt)]);
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
    try {
      const sent = await fetch(endpoint, { method: 'POST', signal: AbortSignal.timeout(8000), headers: {
        authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ requestId: id, to: phone, code, expiresAt }) });
      if (!sent.ok) throw new Error('UNCONFIRMED');
    } catch { return json(response, 503, { error: 'OTP_DELIVERY_UNCONFIRMED', challenge_id: id }); }
    return json(response, 202, { challenge_id: id, expires_at: new Date(expiresAt).toISOString() });
  }
  if (path === '/api/v1/auth/phone/verify' && request.method === 'POST') {
    const input = await body(request), phone = normalizeIranianMobile(input.phone);
    if (secret.length < 32 || !phone || !/^[0-9]{6}$/.test(input.code || '') ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.challenge_id || ''))
      return error(response, 400, 'OTP_INVALID_OR_EXPIRED');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const challenge = (await client.query('SELECT * FROM app.phone_challenges WHERE id=$1 AND phone=$2 AND consumed_at IS NULL AND expires_at>now() FOR UPDATE', [input.challenge_id, phone])).rows[0];
      if (!challenge || challenge.guesses >= OTP_MAX_GUESSES) { await client.query('ROLLBACK'); return error(response,400,'OTP_INVALID_OR_EXPIRED'); }
      await client.query('UPDATE app.phone_challenges SET guesses=guesses+1 WHERE id=$1', [challenge.id]);
      if (!verifyOtpDigest(challenge.digest, otpDigest(secret,challenge.id,phone,input.code))) {
        await client.query('COMMIT'); return error(response,400,'OTP_INVALID_OR_EXPIRED');
      }
      await client.query('UPDATE app.phone_challenges SET consumed_at=now() WHERE id=$1', [challenge.id]);
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [phone]);
      let user = (await client.query('SELECT * FROM app.users WHERE phone=$1', [phone])).rows[0];
      if (user?.disabled_at) { await client.query('COMMIT'); return error(response,403,'ACCOUNT_DISABLED'); }
      if (!user) {
        user = (await client.query("INSERT INTO app.users(phone,display_name,profile_completed) VALUES($1,'New customer',false) RETURNING *", [phone])).rows[0];
        await client.query("SELECT set_config('app.user_id',$1,true)", [user.id]);
        const org = (await client.query('INSERT INTO app.organizations(name,slug) VALUES($1,$2) RETURNING id', ['Customer',`customer-${randomBytes(8).toString('hex')}`])).rows[0];
        await client.query("SELECT set_config('app.org_id',$1,true)", [org.id]);
        await client.query("INSERT INTO app.organization_members(organization_id,user_id,role) VALUES($1,$2,'owner')", [org.id,user.id]);
      }
      const token = await createSession(client,user.id);
      await client.query('COMMIT'); setSessionCookie(response,token);
      return json(response,200,{ user: { id:user.id, phone, name:user.display_name, profile_complete:user.profile_completed },
        next:user.profile_completed ? 'dashboard' : 'complete-profile' });
    } catch(e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
  }
  return null;
}

export async function saveIdentity(request, response, path, auth, deps) {
  const { pool, body, json, error } = deps;
  if (!auth) return error(response,401,'AUTH_REQUIRED');
  if (path === '/api/v1/onboarding/profile' && request.method === 'PUT') {
    const p = validateProfile(await body(request));
    if (!p) return error(response,400,'INVALID_PROFILE');
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query("SELECT set_config('app.user_id',$1,true)", [auth.user.id]);
      await c.query(`INSERT INTO app.customer_identity_profiles(user_id,first_name,last_name,father_name,birth_date,activity)
        VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(user_id) DO UPDATE SET first_name=$2,last_name=$3,father_name=$4,birth_date=$5,activity=$6,updated_at=now()`,
      [auth.user.id,p.firstName,p.lastName,p.fatherName,p.birthDate,p.activity]);
      const user = (await c.query('UPDATE app.users SET display_name=$2,profile_completed=true,updated_at=now() WHERE id=$1 RETURNING id,phone,display_name',[auth.user.id,`${p.firstName} ${p.lastName}`.slice(0,160)])).rows[0];
      await c.query('COMMIT'); return json(response,200,{ user:{ id:user.id, phone:user.phone, name:user.display_name, profile_complete:true } });
    } catch(e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  }
  return null;
}
