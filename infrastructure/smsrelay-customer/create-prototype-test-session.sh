#!/usr/bin/env bash
set -euo pipefail
umask 077
owner_email=${1:?owner email required}
[[ $EUID -eq 0 ]] || { echo 'root required' >&2; exit 1; }
cookie_file=/home/aschkan/.smsrelay-test-cookie
[[ ! -e $cookie_file ]] || { echo 'test cookie already exists' >&2; exit 1; }
token=$(openssl rand -hex 32)
token_hash=$(printf '%s' "$token" | sha256sum)
token_hash=${token_hash%% *}
sudo -u postgres psql -d smsrelay -v ON_ERROR_STOP=1 \
  -v owner_email="$owner_email" -v token_hash="$token_hash" <<'SQL'
BEGIN;
WITH owner_account AS (
  SELECT u.id AS user_id,m.organization_id
  FROM app.users u JOIN app.organization_members m ON m.user_id=u.id
  WHERE lower(u.email)=lower(:'owner_email') AND m.role='owner'
), sole_owner AS (
  SELECT * FROM owner_account WHERE (SELECT count(*) FROM owner_account)=1
), session_row AS (
  INSERT INTO app.sessions(user_id,token_hash,expires_at)
  SELECT user_id,decode(:'token_hash','hex'),now()+interval '10 minutes'
  FROM sole_owner RETURNING id,user_id
), audit_row AS (
  INSERT INTO app.audit_log(organization_id,actor_user_id,action,target_type,target_id)
  SELECT o.organization_id,o.user_id,'admin.prototype_test_session','session',s.id
  FROM session_row s JOIN sole_owner o ON o.user_id=s.user_id
  RETURNING id
)
SELECT 1 / (SELECT count(*) FROM session_row)::int AS session_created,
       (SELECT count(*) FROM audit_row) AS audit_rows;
COMMIT;
SQL
expiry=$(($(date +%s) + 600))
install -o aschkan -g aschkan -m 0600 /dev/null "$cookie_file"
printf 'smsrelay.ir\tFALSE\t/\tTRUE\t%s\tsmsrelay_session\t%s\n' "$expiry" "$token" > "$cookie_file"
chown aschkan:aschkan "$cookie_file"
echo 'short-lived test session created; token redacted'
