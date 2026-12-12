#!/usr/bin/env bash
set -euo pipefail
uid=${1:?device UID required}
secret_file=${2:?secret file required}
[[ $EUID -eq 0 ]] || { echo 'root required' >&2; exit 1; }
[[ $uid =~ ^esp32-[0-9a-f]{12}$ ]] || { echo 'invalid device UID' >&2; exit 1; }
password=$(tr -d '\r\n' < "$secret_file")
[[ $password =~ ^[0-9a-f]{64}$ ]] || { echo 'invalid secret format' >&2; exit 1; }
digest=$(printf '%s' "$password" | sha256sum)
digest=${digest%% *}
sudo -u postgres psql -d smsrelay -v ON_ERROR_STOP=1 \
  -v device_uid="$uid" -v credential_hash="$digest" <<'SQL'
WITH target AS (
  SELECT id FROM app.devices
  WHERE device_uid = :'device_uid' AND organization_id IS NOT NULL
    AND revoked_at IS NULL AND status IN ('claim_pending','online','offline')
), inserted AS (
  INSERT INTO app.device_credentials(device_id,credential_type,credential_hash)
  SELECT id,'mqtt_password',decode(:'credential_hash','hex') FROM target
  WHERE NOT EXISTS (
    SELECT 1 FROM app.device_credentials c
    WHERE c.device_id=target.id AND c.credential_type='mqtt_password'
      AND c.revoked_at IS NULL
  )
  RETURNING id
)
SELECT 1 / (SELECT count(*) FROM inserted)::int AS credential_recorded;
SQL
echo 'device credential hash recorded; secret redacted'
