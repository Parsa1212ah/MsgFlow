#!/usr/bin/env bash
set -euo pipefail
umask 077

# Run as root on the staging host after placing a one-time hex password file
# at a mode-0600 path readable only by the operator. Never print the secrets.
device_uid=${1:?device UID required}
device_secret_file=${2:?device secret file required}
[[ $EUID -eq 0 ]] || { echo 'root required' >&2; exit 1; }
[[ $device_uid =~ ^esp32-[0-9a-f]{12}$ ]] || { echo 'invalid device UID' >&2; exit 1; }
[[ -f $device_secret_file ]] || { echo 'device secret missing' >&2; exit 1; }
device_password=$(tr -d '\r\n' < "$device_secret_file")
[[ $device_password =~ ^[0-9a-f]{64}$ ]] || { echo 'invalid device secret format' >&2; exit 1; }

passfile=/etc/mosquitto/passwd-tls
aclfile=/etc/mosquitto/acl-esp32-diagnostic
worker_env=/etc/smsrelay-customer-worker.env
worker_user=smsrelay-customer-worker
[[ ! -e $worker_env ]] || { echo 'worker env already exists' >&2; exit 1; }
! grep -q "^${device_uid}:" "$passfile" || { echo 'device principal exists' >&2; exit 1; }
! grep -q "^${worker_user}:" "$passfile" || { echo 'worker principal exists' >&2; exit 1; }
! grep -q "^user ${device_uid}$" "$aclfile" || { echo 'device ACL exists' >&2; exit 1; }
! sudo -u postgres psql -d smsrelay -Atqc "SELECT 1 FROM pg_roles WHERE rolname='smsrelay_worker_login'" | grep -q 1 || {
  echo 'worker database login exists' >&2; exit 1;
}

cp -p "$passfile" "${passfile}.bak-pre-customer-20261213"
cp -p "$aclfile" "${aclfile}.bak-pre-customer-20261213"
db_password=$(openssl rand -hex 32)
worker_password=$(openssl rand -hex 32)

# mosquitto_passwd prompts on a pseudo-terminal; Python consumes its output so
# neither the password nor terminal echo is written to deployment logs.
add_mqtt_principal() {
  MOSQ_PASSWORD=$1 python3 - "$passfile" "$2" <<'PY'
import errno, os, pty, sys
password = os.environ.pop('MOSQ_PASSWORD')
passfile, username = sys.argv[1:]
pid, fd = pty.fork()
if pid == 0:
    os.execve('/usr/bin/mosquitto_passwd',
              ['mosquitto_passwd', passfile, username], os.environ)
os.write(fd, (password + '\n' + password + '\n').encode())
while True:
    try:
        if not os.read(fd, 4096):
            break
    except OSError as exc:
        if exc.errno != errno.EIO:
            raise
        break
os.close(fd)
_, status = os.waitpid(pid, 0)
if os.waitstatus_to_exitcode(status) != 0:
    raise SystemExit('mosquitto_passwd failed')
PY
}

add_mqtt_principal "$worker_password" "$worker_user"
add_mqtt_principal "$device_password" "$device_uid"
chown mosquitto:mosquitto "$passfile"
chmod 0600 "$passfile"

cat >> "$aclfile" <<EOF

user $worker_user
topic write smsrelay/v1/devices/+/commands
topic read smsrelay/v1/devices/+/events/message
topic read smsrelay/v1/devices/+/events/device

user $device_uid
topic read smsrelay/v1/devices/$device_uid/commands
topic write smsrelay/v1/devices/$device_uid/events/message
topic write smsrelay/v1/devices/$device_uid/events/device
EOF
chown mosquitto:mosquitto "$aclfile"
chmod 0600 "$aclfile"

sudo -u postgres psql -v ON_ERROR_STOP=1 -d smsrelay <<SQL >/dev/null
CREATE ROLE smsrelay_worker_login LOGIN PASSWORD '$db_password';
GRANT smsrelay_worker TO smsrelay_worker_login;
GRANT CONNECT ON DATABASE smsrelay TO smsrelay_worker_login;
SQL

install -o root -g aschkan -m 0640 /dev/null "$worker_env"
{
  printf 'SMSRELAY_DB_HOST=127.0.0.1\nSMSRELAY_DB_PORT=5432\nSMSRELAY_DB_NAME=smsrelay\nSMSRELAY_DB_USER=smsrelay_worker_login\n'
  printf 'SMSRELAY_DB_PASSWORD=%s\nSMSRELAY_DB_SSL=false\n' "$db_password"
  printf 'SMSRELAY_MQTT_URI=ws://127.0.0.1:9001/mqtt\n'
  printf 'SMSRELAY_MQTT_USERNAME=%s\nSMSRELAY_MQTT_PASSWORD=%s\n' "$worker_user" "$worker_password"
} > "$worker_env"
systemctl reload mosquitto
systemctl is-active --quiet mosquitto
echo 'staging principals and worker environment configured; secrets redacted'
