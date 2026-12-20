// Run alongside customer-api.mjs with the API's database environment.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { pool } from './customer-api.mjs';
import { manageHandoff, redeemHandoff } from './handoff.mjs';
const c = await pool.connect();
try {
  await c.query('BEGIN');
  const deviceUid = 'esp32-' + randomBytes(6).toString('hex');
  const org = (await c.query("INSERT INTO app.organizations(name,slug) VALUES('Rollback test',$1) RETURNING id",[deviceUid])).rows[0].id;
  const wrapper = {connect:async()=>({
    query:(sql,args)=>['BEGIN','COMMIT','ROLLBACK'].includes(sql) ? Promise.resolve() : c.query(sql,args),
    release(){}
  })};
  const manage = (action,days)=>manageHandoff(wrapper,{deviceUid,action,days});
  const use = async code=>{
    await c.query("SELECT set_config('app.device_uid','',true),set_config('app.org_id',$1,true)",[org]);
    return redeemHandoff(c,deviceUid,code,org,'Device');
  };
  assert.ok((await manage('issue',31)).error);
  const first = await manage('issue');
  assert.ok(first.code);
  assert.ok(!(await manage('inspect')).code);
  await manage('revoke');
  assert.equal(await use(first.code),null);
  const second = await manage('issue');
  const third = await manage('issue',1);
  assert.equal(await use(second.code),null);
  assert.ok(await use(third.code));
  assert.equal(await use(third.code),null);
  assert.equal((await manage('issue')).error,'DEVICE_PROTECTED');
  console.log('handoff tests passed');
} finally {
  await c.query('ROLLBACK');
  c.release();
  await pool.end();
}
