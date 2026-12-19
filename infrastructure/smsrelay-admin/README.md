# SMSRelay admin-only physical SMS test

## Admin workspace redesign

Each authorized test device can now have an optional display name. Enter it
while adding the device, or edit and save it from the Devices section later.
Names are stored in the private admin state file, returned only by the
authenticated admin status API, and shown beside the immutable UID in the
device selectors and list. Changing a name does not change ownership, MQTT
identity, ACLs, or SMS routing. Removing a test device removes its saved name.
Names are limited to 48 characters and exclude control characters and HTML
angle brackets. An empty name clears the label and falls back to the UID.
The name feature was deployed to the existing site and admin service on
2026-12-19. Previous files are backed up at
`/root/smsrelay-device-names-backup-130dfa0`. The service restarted active;
public `admin.js` contains the name form and the unauthenticated admin status
endpoint still returns 401. No SMS was sent for this verification.

The local admin UI now separates sending, authorized devices, history, and site
settings. History has text search, status filtering, and pagination over the
latest 50 attempts. The send form validates the recipient and UTF-8 message
size, shows the selected device and latest result, and clears confirmation
after edits. Persian and English layouts were visually checked at desktop and
mobile widths. All 74 Node tests passed. The three static admin files were
deployed to `/home/aschkan/Desktop/msgflow-site/` on 2026-12-18, with the
previous versions backed up at `/root/smsrelay-admin-design-backup-1797618647`.
HTTP-served asset checksums matched the deployed files, and the authenticated
live page showed the four new navigation sections. No SMS was sent for this
UI verification. The site SMS device selector remains a stored setting only;
automatic site-originated SMS is not implemented.

## Test devices and customer ownership

The `/admin` page has a **Manage test devices** form for adding and removing
test devices. It updates the server-only `SMSRELAY_TEST_DEVICE_UIDS`
allowlist and the broker's exact admin ACL. Each ID must be an ESP32 UID in
`esp32-` plus twelve lowercase hexadecimal characters. The admin service
subscribes only to that UID's event topics and publishes only to its command
topic; no `+` or `#` ACL wildcards are used. The selected UID is stored with
each attempt, so a later selection change cannot redirect a waiting request.

Before a device can be added, it must already have its own MQTT principal and
the exact device ACL (read its command topic; write its message and device
event topics). The form does not create credentials, write firmware, claim a
device, or send an SMS. For a registered customer device, the administrator
must explicitly confirm the owner's permission. The root-owned service binds
that test access to the device's current organization in
`SMSRELAY_ADMIN_CUSTOMER_TEST_BINDINGS`. It checks the binding again before
SMS dispatch. A changed or revoked ownership blocks dispatch. Factory devices
must be unclaimed. Adding or removing is blocked while an SMS test is active.
The panel reconnects with the updated subscriptions.

Select a device in the test dropdown to see its status and enable testing.
The status card stays hidden until a device is selected. Removing a UID from
`/admin` revokes the admin panel's topic access and leaves customer ownership
and the device's separate ACL unchanged.

The **Site SMS device** selector persists an administrator-selected UID in the
private admin state file. It accepts an authorized test device and verifies its
current ownership binding. Removing that device clears the selection. This is
the stored default for a future site-originated SMS workflow. No automatic
site notifications are currently dispatched through this setting.

The test form accepts an editable Iranian mobile number in `09`, `98`, `+98`,
or `0098` form and normalizes it to E.164. Each request stores its exact
destination privately with its device UID and message. A queued request keeps
that destination through reconnects. A request ID reused with a different
destination is rejected. Public status does not expose attempt recipients.

The admin server and browser files were updated on 2026-12-17 with a backup at
`/root/smsrelay-admin-ui-backup-1797533802`. The running service returned 401
for unauthenticated status and 200 for the admin page. Authenticated checks
confirmed one test device, rejection of an invalid site UID, and persistence
of `esp32-ec94cb6d7380` as the site default. The send attempt count did not
change. The 71 Node tests passed locally. No live SMS was sent in this update.

The older `SMSRELAY_TEST_DEVICE_UID` setting remains required for mapping
legacy history entries that have no stored UID. It is not automatically added
to an explicit `SMSRELAY_TEST_DEVICE_UIDS` list. The installer initializes the
new list empty. Customer test access requires the explicit permission step.

`install_server.py --install-device-manager` installs the root-owned
socket-activated ACL service used by the form. It listens only on
`/run/smsrelay-admin-device-manager.sock`, accessible to the `aschkan` service
account, and its systemd unit grants write access only to the admin environment
and Mosquitto ACL files. No `sudoers` rule is used.

The current physical prototype is associated with the owner's organization.
It can be explicitly enabled for an administrative test with owner permission.

## Durable offline queue — 2026-12-13

The current admin route accepts a confirmed request while the ESP32 or broker
is unavailable. A new `waiting_device` record is saved before any network
operation. Only one active request is allowed for this fixed prototype; its
24-hour deadline and a cancel action are shown in Persian and English. Requests
are bound to the configured device and destination; a configuration change
cancels a waiting record instead of redirecting it. Expiry and cancellation
apply only before dispatch. Existing unknown attempts are never requeued.

A five-second scheduler and authenticated device-online events trigger a
bounded, harmless `device.ping` challenge. A recent heartbeat alone cannot
release an SMS: the configured device must return a fresh matching
`device.ping.result` on its own event topic. Probes may repeat; SMS publication
does not. The firmware already supports these messages, so this change does
not require a flash, broker ACL update, retained commands or persistent MQTT
sessions.

Before publishing `sms.send`, the service persists the existing `queued`
publication-boundary status, then starts the two-minute result timer. A crash,
broker disconnect or missing result after this boundary remains
`outcome_unknown`, without automatic republication. Restart preserves only
`waiting_device` as safely dispatchable; legacy `queued`/`broker_accepted`
records remain conservative unknown outcomes. Duplicate, stale or wrong-device
PONGs cannot release another SMS. A disconnect between the readiness reply and
the SMS/result exchange can still produce an unknown outcome; this is not an
exactly-once delivery guarantee.

`POST /api/admin/cancel` takes `{ "id": "<attempt UUID>" }`, with the same
session, Origin and CSRF requirements as sending. It cancels only a waiting
request; it cannot cancel a possibly executed SMS. The API returns the waiting
deadline as `queueExpiresAt` in status/history.

The code was deployed to the existing admin service after a backup at
`/home/aschkan/Desktop/smsrelay-offline-backup-20261213-164215`. The history
file was retained. Public assets include the queue/cancel controls, and the
unauthenticated status endpoint still returns 401. The full local Node suite
passed 62/62, including durable restart, stale heartbeat, challenge correlation,
cancellation, expiry, broker recovery and Persian/English UI behavior. At
deployment, the USB serial port was absent and physical offline/reconnect
validation was pending. In the subsequent operator follow-up, the user reported
that the power-off/reconnect queue test passed and the SMS arrived on the phone.
This is user-reported physical evidence; no new serial trace was captured by
the agent. The user clarified that receipt meant seeing the SMS on the handset,
not an automatic delivery-confirmation status in the panel. Carrier delivery
report processing remains unimplemented. No old SMS was resent during deployment.

This service serves the public static site and the administrator-only `/admin`
diagnostic page through the existing `smsrelay.ir` HTTPS route. It binds only
to `127.0.0.1:8102`, the upstream already used by that route. It does not
change DNS, the reverse proxy, TLS termination, or the ESP32's WSS connection.

## Security boundaries

- The customer app is still a frontend preview; this service does not add
  production customer registration, tenant management, or an arbitrary SMS API.
- The admin page uses a password-derived login, secure HttpOnly/SameSite
  session cookie, same-origin checks, CSRF token, and login rate limits.
- The MQTT identity is separate from the ESP32 identity. Configure
  `SMSRELAY_TEST_DEVICE_UID` to the ESP32 identity derived from its station MAC
  (`esp32-` followed by twelve lowercase hexadecimal digits). Its ACL is limited
  to writing that device's `/commands` topic and reading only its `/events/message`
  and `/events/device` topics. The server sends the firmware's version-1
  `sms.send` envelope and subscribes to the current firmware event contract.
- The server connects to the broker over `ws://127.0.0.1:9001/mqtt`, a listener
  bound to loopback on this same host. The ESP32 continues to use
  `wss://mqtt.smsrelay.ir/mqtt` with TLS.
- The admin tool keeps a durable history of unique send attempts. An authenticated
  administrator may edit the recipient and SMS message in the form. The message is validated to 512 UTF-8 bytes
  and the ESP32 PDU encoder's BMP/UCS-2 limits before publication. A repeated
  HTTP request ID returns its saved attempt without another MQTT publish. An
  uncertain result is never automatically retried; a new attempt requires a
  distinct request ID and explicit warning acknowledgement. Modem acceptance
  does not prove handset receipt.
- The device must be running the opt-in panel-test firmware. SAFE_BOOT does not
  receive SMS commands. The panel shows recent device presence from its
  authenticated device event topic; verify that the device is online before
  sending.

## Runtime configuration

The service unit is `smsrelay-admin.service`. The server-only environment file
is `/etc/smsrelay-admin.env`, mode `0600` or `0640` and owned by root with only
the service account able to read it. Its untracked template is
[`../../web/admin.env.example`](../../web/admin.env.example). Generate a unique
admin password and a dedicated MQTT password; store only the PBKDF2 hash/salt
for the admin login. Never commit a populated env file, password, or broker
hash.

The attempt history is stored at `/var/lib/smsrelay-admin/test-state.json`,
created with mode `0600` and persisted across service restarts. Existing version
1 one-shot state migrates to the version 2 attempt history without discarding its
status. Do not delete the file: it contains the audit trail and request
idempotency records. The firmware maintains its own NVS replay guard and has a
bounded journal of 32 command IDs.

Deploy `admin-server.mjs` and `mqtt-wss-client.mjs` in the service working
directory; serve only the allowlisted public assets from the existing site
directory. The Python static-server process currently bound to port 8102 must
be stopped before starting this systemd service. Keep a rollback copy of the
static directory and service unit. After installation, verify `/` and `/admin`
over HTTPS, verify unauthenticated `/api/admin/status` returns 401, verify the
admin MQTT session subscribes to both device event topics, and confirm the
configured device reports online before allowing an operator to submit a test.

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

## Panel protocol repair — 2026-12-13

Source review found that the admin service contract described above was stale:
it published the retired diagnostic topic/schema, while the current panel-test
firmware accepts `sms.send` version 1 on the configured device's `/commands`
topic and returns `sms.result` / `device.online` on its per-device event
topics. Repository source now uses the firmware contract, a durable
multi-attempt history with request-ID idempotency, exact device-topic ACL
rules, and result acknowledgements. The known prototype UID is
`esp32-ec94cb6d7380`, derived from the verified ESP32 station MAC documented in
`../mqtt-staging-validation.md`.

Commit `d0c6dd2` was deployed on 2026-12-13. Before the update, the current
panel assets, service code and `test-state.json` were copied to
`/home/aschkan/Desktop/smsrelay-admin-backup-20261213-1210`. The existing state
file was retained and migrated from the one-shot schema to the attempt-history
schema; it was not cleared. `SMSRELAY_TEST_DEVICE_UID` now matches the verified
prototype, and `install_server.py --repair-mqtt` replaced only the admin MQTT
user's ACL block with the exact device command and event topics. MQTT
authentication and both event subscriptions passed; no publish was attempted
during this check. The service is active, `/admin` returns HTTP 200, and
unauthenticated status still returns 401. No DNS, reverse proxy, TLS listener,
customer service, firmware, or SMS transmission was changed. A live SMS and
handset receipt remain untested after this panel repair.

## Single-checkbox send confirmation — 2026-12-13

The admin send form uses one contextual checkbox for operator readiness and
real-SMS confirmation. If any earlier attempt has an unknown outcome, the same
checkbox text warns that the earlier SMS may still arrive and that a new attempt
can create a duplicate. The server requires the matching unknown-outcome
acknowledgement in that case. Request-ID idempotency, active-attempt exclusion,
and the no-automatic-retry behavior remain enforced. The checkbox is an
operator acknowledgement, not a delivery guarantee; modem acceptance and
handset receipt remain distinct states. This UI change does not send an SMS or
modify firmware, broker policy, or the customer's device.

## Durable modem diagnostic display — 2026-12-14

Authenticated status now includes the stored `resultErrorCode` on both the
latest job and attempt history. The panel renders only predefined Persian and
English explanations; unknown codes are hidden and raw modem responses are
never rendered. The existing result handler persists and acknowledges these
codes without changing statuses, delivery claims, request idempotency, or the
offline-queue dispatch policy. `OUTCOME_UNKNOWN` is never automatically retried.
Older `MODEM_OUTCOME_UNKNOWN` entries cannot gain detail retroactively.

The firmware diagnostic meanings are maintained in the
[firmware README](../../firmware/esp32/README.md#durable-modem-failure-diagnostics--2026-12-14).
All 64 Node tests passed, including restart preservation of the detailed code,
duplicate event handling without a new SMS publish, and bilingual allowlisted
display. Admin code and assets were deployed with history preserved and backup
`/home/aschkan/Desktop/smsrelay-modem-diagnostics-backup-20261214-082757`.
Authenticated history and public assets showed the new diagnostics; the service
was active and unauthenticated status still returned 401. The deployment did
not change the broker, DNS, TLS/proxy, or customer-service configuration.

An initial deployment guard refused an active operator request. Firmware was
nevertheless flashed separately before that refusal was inspected, potentially
interrupting that request. The recovered result is `MODEM_SEND_INTERRUPTED`,
with no automatic retry. See the [incident record](../../docs/progress.md#2026-12-14-overnight-send-failure-and-durable-modem-diagnostics).
For future maintenance, prevent new submissions before checking/draining active
work, keep that exclusion until flashing and deployment end, and abort the whole
sequence if any active-request guard fails. A status snapshot is not a lock.
## Device ownership check service fix — 2026-12-17

On the deployed host, the explicitly configured root service identity left the
manager without `CAP_SETUID` under `NoNewPrivileges`. Customer-device ownership
checks consequently returned `DEVICE_OWNERSHIP_CHECK_UNAVAILABLE`. The system
unit now uses the default root identity and retains its other restrictions.
The read-only PostgreSQL query runs directly as `postgres` with cleared
supplementary groups, a minimal environment, and a five-second timeout.
Failures log only a bounded category and exit code.

The authenticated admin add-customer operation and subsequent authorization
check were verified for the existing customer device. Ownership was retained.
The panel reported the device offline based on its last heartbeat. No SMS
command was issued during this verification. Run the isolated lookup tests with
`python -m unittest discover -s tests -p test_device_manager.py` from the root.
