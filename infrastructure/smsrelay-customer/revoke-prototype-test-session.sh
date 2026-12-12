#!/usr/bin/env bash
set -euo pipefail
cookie_file=/home/aschkan/.smsrelay-test-cookie
[[ $EUID -eq 0 ]] || { echo 'root required' >&2; exit 1; }
[[ -f $cookie_file ]] || { echo 'test cookie missing' >&2; exit 1; }
token=$(awk -F '\t' '$6 == "smsrelay_session" {print $7}' "$cookie_file")
[[ $token =~ ^[0-9a-f]{64}$ ]] || { echo 'invalid test cookie' >&2; exit 1; }
token_hash=$(printf '%s' "$token" | sha256sum)
token_hash=${token_hash%% *}
sudo -u postgres psql -d smsrelay -v ON_ERROR_STOP=1 -v token_hash="$token_hash" <<'SQL'
UPDATE app.sessions SET revoked_at=now()
WHERE token_hash=decode(:'token_hash','hex') AND revoked_at IS NULL;
SQL
rm -f -- "$cookie_file"
echo 'test session revoked; cookie removed'
