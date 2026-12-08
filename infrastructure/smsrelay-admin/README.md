# SMSRelay admin-only physical SMS test

This service serves the public static site and the administrator-only `/admin`
diagnostic page through the existing `smsrelay.ir` HTTPS route. It binds only
to `127.0.0.1:8102`, the upstream already used by that route. It does not
change DNS, the reverse proxy, TLS termination, or the ESP32's WSS connection.

## Security boundaries

- The customer app is still a frontend preview; this service does not add
  production customer registration, tenant management, or an arbitrary SMS API.
- The admin page uses a password-derived login, secure HttpOnly/SameSite
  session cookie, same-origin checks, CSRF token, and login rate limits.
- The MQTT identity is separate from the ESP32 identity. Its ACL should allow
  only write access to `smsrelay/v1/devices/diagnostic/command` and read access
  to `smsrelay/v1/devices/diagnostic/events/test-sms`.
- The server connects to the broker over `ws://127.0.0.1:9001/mqtt`, a listener
  bound to loopback on this same host. The ESP32 continues to use
  `wss://mqtt.smsrelay.ir/mqtt` with TLS.
- The admin tool has a persistent one-shot journal. The recipient remains fixed
  in server configuration; an authenticated administrator may edit the SMS
  message in the form. The message is validated to 512 UTF-8 bytes and the
  ESP32 PDU encoder's BMP/UCS-2 limits before publication.
  An uncertain result is not retried. Modem acceptance does not prove handset
  receipt.
- The device must be running the opt-in panel-test firmware with an unused
  NVS journal. SAFE_BOOT does not receive SMS commands. Device online status
  is not currently exposed to the panel, so verify test firmware and MQTT
  subscription from the device diagnostics before using the send control.

## Runtime configuration

The service unit is `smsrelay-admin.service`. The server-only environment file
is `/etc/smsrelay-admin.env`, mode `0600` or `0640` and owned by root with only
the service account able to read it. Its untracked template is
[`../../web/admin.env.example`](../../web/admin.env.example). Generate a unique
admin password and a dedicated MQTT password; store only the PBKDF2 hash/salt
for the admin login. Never commit a populated env file, password, or broker
hash.

The one-shot state file is `/var/lib/smsrelay-admin/test-state.json`, created
with mode `0600` and persisted across service restarts. Do not clear it to
repeat an uncertain test. The firmware maintains its own NVS replay guard.

Deploy `admin-server.mjs` and `mqtt-wss-client.mjs` in the service working
directory; serve only the allowlisted public assets from the existing site
directory. The Python static-server process currently bound to port 8102 must
be stopped before starting this systemd service. Keep a rollback copy of the
static directory and service unit. After installation, verify `/` and `/admin`
over HTTPS, verify unauthenticated `/api/admin/status` returns 401, and verify
the admin MQTT session connects before allowing an operator to submit the
one-shot test.

## Historical activation checklist (superseded by the verified result below)

The owner confirmed Aschkan is offline on 2026-12-08. Source changes are
prepared and locally tested, but `/admin` and its send API are not live yet.
The public app now discovers `/admin` through a read-only `/api/test-config`
response; the unauthenticated local `/api/test-sms` route is never enabled by
this service.

Before a real send, install the dedicated MQTT account and restricted ACL,
deploy the allowlisted assets and service, and verify HTTPS login, CSRF, and
the broker subscription. Check the fixed destination and the edited message
before submission. Then flash the opt-in panel-test image, verify the physical
device subscription, and submit the authorized one-shot test during its
five-minute command window. Record broker acceptance,
modem acceptance, and handset receipt separately. Neither server nor device
journals should be cleared after an uncertain result. SAFE_BOOT and unrelated
services remain unchanged by the source-only fix.

## Live activation and verified SMS — 2026-12-08

The administrator-only service is running behind the existing `smsrelay.ir`
HTTPS route at `https://smsrelay.ir/admin`. It binds to `127.0.0.1:8102` and
uses the pre-existing reverse-proxy route; DNS, TLS termination, and proxy
configuration were not changed. The customer application remains a frontend
preview and is not a production customer SMS API.

The dedicated `smsrelay-panel-admin` MQTT principal is restricted to the
diagnostic command and result topics. The broker and admin session connected,
and the authenticated API rejected unauthenticated status requests. An
authorized one-shot test was submitted from the admin panel to the ESP32 on
COM5. The broker acknowledged the command, the ESP32 received it over WSS/TLS,
and SIM800C returned `+CMGS` and final `OK` for both UCS-2 PDU parts. The ESP32
published its `MODEM_ACCEPTED` result and received the result-topic PUBACK. The
operator separately confirmed receipt on the destination handset.

The persistent server and device one-shot journals are consumed. Do not clear
them or resend this fixed test. Admin login details were generated locally and
are kept in ignored `web/.admin-credentials.txt`; never commit or paste that
file into chat. The service environment remains server-only. After the test,
the SAFE_BOOT image was flashed to COM5; the boot log confirmed no modem
commands, UART1 traffic, Wi-Fi, MQTT, or credential access. NVS was not erased.

The next editable-message attempt used the separate `msgflow_panel3` journal.
The ESP32 completed network and SIM800C preflight and sent Ctrl+Z after the PDU
prompt, but no `+CMGS` or final `OK` arrived before the bounded timeout. The
device published `OUTCOME_UNKNOWN`, did not retry, and handset receipt was not
verified. SAFE_BOOT was restored afterward; the server and device journals for
that attempt remain consumed.
