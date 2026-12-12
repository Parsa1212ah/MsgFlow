-- One-time lab ownership assignment after reading the board MAC over USB.
-- Run as the migration administrator with -v device_uid=... -v owner_email=...
-- This does not replace the customer claim-code flow for shipped devices.
BEGIN;

WITH physical_device AS (
  SELECT id FROM app.devices
  WHERE device_uid = :'device_uid' AND organization_id IS NULL AND status = 'unclaimed'
    AND revoked_at IS NULL
  FOR UPDATE
), owner_candidates AS (
  SELECT u.id AS user_id, m.organization_id
  FROM app.users u
  JOIN app.organization_members m ON m.user_id = u.id
  WHERE lower(u.email) = lower(:'owner_email') AND m.role = 'owner'
), sole_owner AS (
  SELECT * FROM owner_candidates WHERE (SELECT count(*) FROM owner_candidates) = 1
), claimed AS (
  UPDATE app.devices d
  SET organization_id = o.organization_id, status = 'claim_pending',
      name = 'SMSRelay prototype', claimed_at = now(), updated_at = now()
  FROM physical_device p CROSS JOIN sole_owner o
  WHERE d.id = p.id
  RETURNING d.id, d.organization_id, o.user_id
), audited AS (
  INSERT INTO app.audit_log(organization_id,actor_user_id,action,target_type,target_id,metadata)
  SELECT organization_id,user_id,'device.physical_usb_claim','device',id,
         jsonb_build_object('method','usb_mac_verified')
  FROM claimed
  RETURNING id
)
SELECT 1 / (SELECT count(*) FROM claimed)::int AS claimed_exactly_one,
       (SELECT count(*) FROM audited) AS audit_rows;

COMMIT;
