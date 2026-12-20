import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';

const hash = text => createHash('sha256').update(text).digest();
export function bridgeAllowed(request, token) {
  return Boolean(token && ['127.0.0.1','::ffff:127.0.0.1'].includes(request.socket.remoteAddress)
    && timingSafeEqual(hash(request.headers.authorization || ''), hash('Bearer ' + token)));
}

export async function manageHandoff(pool, {deviceUid, action, days = 7}) {
  if (!/^esp32-[a-f0-9]{12}$/.test(deviceUid) || !['inspect','issue','revoke'].includes(action) ||
      !Number.isInteger(days) || days < 1 || days > 30) return {error:'INVALID_HANDOFF'};
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query("SELECT set_config('app.device_uid',$1,true)", [deviceUid]);
    if (action === 'issue') {
      await c.query("INSERT INTO app.devices(device_uid,name) VALUES($1,$1) ON CONFLICT(device_uid) DO NOTHING",[deviceUid]);
    }
    const row = (await c.query(`SELECT id, organization_id, status, revoked_at,
      CASE WHEN handoff_until>now() THEN handoff_until END AS expiry
      FROM app.devices WHERE device_uid=$1 FOR UPDATE`,[deviceUid])).rows[0];
    const state = row?.revoked_at || ['revoked','quarantined','claim_pending'].includes(row?.status)
      ? 'blocked' : row?.organization_id ? 'owned' : 'free';
    const result = {state, expiry:row?.expiry || null};
    if (state === 'owned' && action === 'inspect') {
      result.owner = (await c.query('SELECT name FROM app.organizations WHERE id=$1',[row.organization_id])).rows[0]?.name;
    }
    if (action !== 'inspect') {
      if (state !== 'free' || !row) return {error:'DEVICE_PROTECTED'};
      const code = action === 'issue' ? randomBytes(16).toString('hex') : null;
      result.expiry = (await c.query(`UPDATE app.devices SET handoff_hash=$2,
        handoff_until=CASE WHEN $2::bytea IS NULL THEN NULL ELSE now()+$3::int*interval '1 day' END
        WHERE id=$1 RETURNING handoff_until`,[row.id,code ? hash(code) : null,days])).rows[0].handoff_until;
      if (code) result.code = code;
    }
    await c.query('COMMIT');
    return result;
  } finally { await c.query('ROLLBACK').catch(()=>{}); c.release(); }
}

export async function redeemHandoff(c, uid, code, org, name) {
  if (!/^[a-f0-9]{32}$/i.test(code)) return null;
  return (await c.query(`UPDATE app.devices SET organization_id=$3, name=$4,
    status='claim_pending', claimed_at=now(), updated_at=now(), handoff_hash=NULL,handoff_until=NULL
    WHERE device_uid=$1 AND handoff_hash=$2 AND handoff_until>clock_timestamp()
    AND organization_id IS NULL AND revoked_at IS NULL AND status IN ('unclaimed','online','offline')
    RETURNING id,device_uid,name,status,hardware_model,firmware_version,last_seen_at,claimed_at`,
    [uid,hash(code.toLowerCase()),org,name])).rows[0] || null;
}
