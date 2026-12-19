# SMSRelay local website

The public home page now describes the customer-owned SMSRelay device without
listing prototype component names. The ESP32 + SIM800C architecture remains in
the firmware and hardware docs. The visual refresh was deployed on 2026-12-19
with a backup at `/root/smsrelay-home-backup-20261219`; Persian, English,
desktop and mobile layouts were checked locally and the live page was verified.
Incoming SMS is not yet a working customer feature. Its implementation and
qualification sequence is documented in
[the inbound SMS plan](../docs/inbound-sms-plan.md).

This directory contains the local reviewable website and customer-application frontend.

## Admin offline queue — 2026-12-13

The deployed admin send page now durably queues a new request for up to 24 hours
when the device or broker is unavailable. It shows the deadline and a cancel
button until dispatch. A fresh device readiness challenge is required before
SMS publication, even when the last heartbeat still says online. Restart keeps
unsent requests queued; uncertain prior attempts are never automatically
replayed. The single confirmation checkbox remains. This change targets the
admin page used by the physical prototype; it does not change the separate
customer-worker queue. See the [admin queue contract and deployment evidence](../infrastructure/smsrelay-admin/README.md#durable-offline-queue--2026-12-13).

## Customer SMS panel status - 2026-12-13

When the production customer API is available, the customer app submits a
tenant-authorized message to the API. HTTP 202 means the database queued the
request; it is not modem acceptance or phone delivery. The live worker uses
the transactional outbox and a device-scoped MQTT principal. An authenticated
HTTPS request was published to the physical ESP32; the owner confirmed that
the complete Persian multipart SMS reached the phone. The device reported
`OUTCOME_UNKNOWN`, so the persisted status remains `unknown` despite the
separate handset confirmation. Do not retry that command. The device still
runs a bounded engineering profile rather than an always-on release image.
The current `app.js` was backed up and deployed on the live site; its SHA-256
matched a fresh HTTPS download. This confirms the public asset, not a browser
rendering test.
The device connection check returned a backend-confirmed PONG from the physical
ESP32 through the authenticated public API, with no modem operation or SMS.

Run without installing dependencies:

```powershell
cd web
python -m http.server 4173
```

Open `http://localhost:4173/` for the public site or `http://localhost:4173/app.html#login` for the local application shell.

## Local customer backend

For a working local customer flow (rather than browser-only `localStorage`),
run the dependency-free development server from the repository root:

```powershell
node web/customer-server.mjs
```

Then open `http://localhost:4174/`. The server provides local-only
registration/login sessions, profile settings, device-claim records, a
non-delivery message queue, and preview API-key generation through
`/api/local/*`. Passwords are stored as scrypt hashes and the local state file
(`web/.local-customer-data.json`) is ignored by Git. The queue deliberately
does not publish to MQTT or send through an ESP32; `sentToModem` remains false.
This is a development foundation, not a production authentication, tenant,
SMS, or device-ownership service. It must not be exposed to a LAN or deployed
without the production security and data-model work described in the roadmap.

The public site includes Home, About, How it works, Features, Use cases,
Hardware, Security, API introduction, Pricing, FAQ and Contact sections. It is
Persian-first with an English switch, RTL/LTR direction changes, responsive
layouts and accessible landmark/heading structure. The customer application
shell includes registration/login, dashboard, device claiming, editable SMS
composition, history, API-key presentation and account settings. The local
preview persists in browser `localStorage`; production account data, message
history and the one-time API key remain in memory and are loaded from the API
as needed. A page refresh discards a newly displayed production API key.

The yellow local-preview banner appears only when the production API is not
available. The secure administrator diagnostic at `/admin` is a separate flow.

## Production customer backend

The production customer API is now implemented in `customer-api.mjs` and uses
the PostgreSQL schema under `../infrastructure/smsrelay-customer/`. It provides
registration/login sessions, forced-RLS tenant queries, device-claim checks,
idempotent message queue insertion with an outbox event, and one-time API key
creation. The live service listens only on `127.0.0.1:8110`; the existing
`smsrelay.ir` web service proxies `/api/v1/*` internally to it. The dashboard
tries this API first; it falls back to the local preview only when the API path
returns 404 before a production API has been confirmed. Once the production API
has responded, outages fail closed rather than writing to local preview state.

The API writes messages and outbox events atomically. The active
`customer-mqtt-worker.mjs` service handles device-scoped topics, five-minute
expiry, presence gating, result deduplication, and terminal unknown outcomes
without automatic republishing. Migrations 004 and 005, worker login, exact
prototype-device ACL/principal and the matching firmware are deployed. The
physical prototype was associated with the owner's organization by a
one-off audited operator claim; retail one-time claim-code issuance remains
unimplemented. The panel can submit a real SMS request, but the firmware
listens for only a five-minute test window after boot. A backend queue response
proves only database acceptance. Rate limits, email verification, password
reset, credential rotation and a backup/restore drill remain open.

## One-shot hardware SMS test panel

`test-server.mjs` is a local-only engineering bridge for the separately gated ESP32 panel-test image. It binds only to `127.0.0.1:4173`, reads the staging MQTT URI and credentials from the ignored `firmware/esp32/sdkconfig.mqtt`, and connects using WSS. It accepts one explicit confirmation, publishes one fixed-destination test command to the diagnostic device topic, and tracks the modem result. The recipient comes from the local `MSGFLOW_TEST_DESTINATION` environment variable and is masked in the UI and logs. This local bridge still uses its fixed engineering message; the authenticated domain admin panel supports editing the message. It cannot send arbitrary customer SMS and is not a production backend.

Requirements: Node.js 22 or later; the ignored MQTT sdkconfig populated with working staging credentials; the ESP32 flashed with `MSGFLOW_MQTT_SMS_TEST` and online; and the local environment variable set to the previously authorized test destination. From the repository root in PowerShell:

```powershell
$env:MSGFLOW_TEST_DESTINATION = Read-Host "Authorized test destination"
node web/test-server.mjs
```

Open the printed local URL, select **Send SMS test**, review the engineering message and masked recipient, then confirm once. This local server allows only one attempt per process. The device keeps a persistent NVS one-shot journal and refuses later command replays; uncertain submission is never retried. A broker PUBACK means broker acceptance only. A device result of `MODEM_ACCEPTED` means SIM800C returned `+CMGS` and final `OK`; neither proves receipt on the destination handset. Verify the phone separately. Restarting the local server does not clear the device journal.

The route is deliberately limited to loopback and fixed content. Account login, ownership, tenant isolation, ordinary SMS sending, durable backend queues, and production authorization remain unimplemented. Never expose this test server to a LAN or production network, and do not commit sdkconfig or credentials. See `../firmware/esp32/README.md` for the gated firmware build/flash steps.

## Historical public website status (superseded by the update below)

As of 2026-12-08, the reviewed static site is served at [https://smsrelay.ir](https://smsrelay.ir). The deployment contains only `index.html`, `app.html`, `app.js`, and `styles.css`; the local test server, broker settings, device credentials, and repository README are not public assets. The configured reverse-proxy route and TLS termination were left unchanged.

The customer application remains a frontend preview. Production registration, login, device claiming, account data, API credentials, and customer SMS sending are not implemented. The `/api/test-config` route is absent on the public site; the one-shot SMS test bridge stays local and loopback-only. Do not describe the public panel as able to send SMS until a separately reviewed production backend is implemented and deployed.

The admin service and `/admin` assets are prepared locally but are not active on the public host. The last deployment attempt found the DNS target `86.104.83.239` unreachable on both HTTPS and the authorized SSH port. A reachable private host has a separate static mirror and no local MQTT broker, so it was not used as a substitute. No DNS, reverse-proxy, or production service changes were made for the admin panel.

On 2026-12-08 the owner confirmed that the Aschkan server is offline. The
website send page has now been corrected in source: when served by the admin
backend, `/api/test-config` advertises an authenticated `/admin` entry point,
and the customer preview links there instead of attempting the local-only
`/api/test-sms` endpoint. That legacy send endpoint remains unavailable on the
public backend. No destination, message or credentials are returned by this
public discovery endpoint. A static-only preview still reports that the send
service is unavailable; it cannot send an SMS by itself.

The admin page polls connection and job status while idle as well as during a
test. Polling preserves the operator's form input. A failed status check,
in-flight submission, or lost submission response disables sending; the page
never automatically repeats a POST. The backend preserves known modem results
against duplicate/contradictory result messages and refuses inconsistent saved
one-shot state. Missing public assets return 404 without crashing the service.

Validation: `npm test` passed 24 tests, including HTTP auth/CSRF, public-route
discovery, persisted unknown outcomes, duplicate protection, and UI event/
polling tests using a simulated DOM and MQTT. JavaScript syntax checks passed.
Browser automation could not initialize (`failed to write kernel assets`), so
these are not browser rendering checks. No new firmware flash or physical SMS
test was performed for this fix. The admin service is still not deployed.

## Admin-only physical SMS test

The `/admin` page is a separate, administrator-only first-device diagnostic tool. Its server process reaches the same-host Mosquitto WebSocket listener through loopback; the ESP32 still connects to the public broker over WSS/TLS. A dedicated MQTT account is restricted to the configured device's command and event topics. The destination remains fixed by server configuration; an authenticated administrator can edit the message, which is validated against the ESP32's 512-byte BMP/UCS-2 limits before publication. The page masks the destination, requires a secure admin session, CSRF token, operator confirmation that the device test firmware is active, a second SMS confirmation, and a typed confirmation phrase. Each send has a distinct command ID and is recorded durably; uncertain attempts are never retried automatically. A modem acceptance result does not verify delivery to the phone.

This is not customer authentication or a production SMS API. The firmware must be running the opt-in panel-test image; SAFE_BOOT does not receive SMS commands. The panel targets one configured device UID, follows the firmware's version-1 device command/result schema, and shows recent presence from authenticated device events. Each manually requested send has a distinct command ID and is retained in durable history. HTTP request IDs prevent a repeated request from republishing. An unknown prior result stays visible and requires a separate warning acknowledgement before a fresh attempt. The device retains its 32-entry replay journal. The deployment config template is `admin.env.example`; keep real environment files, admin credentials, and broker passwords out of Git. The service binds to loopback and is intended to sit behind the existing HTTPS route. `test-server.mjs` remains a local-only engineering bridge and is never deployed.

## Live admin SMS test status — 2026-12-08

The administrator-only panel is now live at [https://smsrelay.ir/admin](https://smsrelay.ir/admin) behind
the existing HTTPS route. No DNS, reverse-proxy, TLS termination, or unrelated
service configuration was changed. The public customer application is still a
frontend preview; customer registration, tenant isolation, device claiming,
credentials, and general SMS sending still need a production backend.

An authorized one-shot SMS was submitted from the admin panel to the physical
ESP32 on COM5. MQTT command PUBACK, device command receipt over WSS/TLS, SIM800C
`+CMGS` and final `OK` for both UCS-2 PDU parts, and the MQTT result PUBACK were
observed. The operator separately confirmed that this SMS arrived on the
destination phone. Both persistent one-shot journals are consumed; do not
clear them or repeat the test.

The subsequent editable-message attempt used the new `msgflow_panel3` journal.
The device completed Wi-Fi/MQTT/TLS and SIM800C preflight, received the PDU
prompt and transmitted Ctrl+Z, but no `+CMGS` or final `OK` arrived before the
bounded timeout. Its result was `OUTCOME_UNKNOWN`; the firmware did not retry
and handset receipt was not verified. SAFE_BOOT was restored afterward.

The local admin login file is the ignored `web/.admin-credentials.txt`. Keep
its contents private and out of Git. The /admin tool is an engineering
diagnostic, not a customer SMS feature.

## Device presence

The customer dashboard reads tenant-scoped device status from the customer API
and refreshes it every 15 seconds. The admin diagnostic page shows the
configured prototype UID and last device event. Both use a 90-second freshness
window. These indicators prove recent server connectivity, not physical power
state; Wi-Fi or internet failure also appears offline. See
[`docs/device-presence.md`](../docs/device-presence.md) for status semantics and
the current single-device admin-panel scope.

## Public asset deployment — 2026-12-11

The verified public assets (`index.html`, `app.html`, `app.js`, and
`styles.css`) were uploaded to the existing `/home/aschkan/Desktop/msgflow-site`
directory on the reachable SMSRelay server. A dated backup was created under
`/home/aschkan/Desktop/msgflow-site-backups/20261211-213912` before replacement;
remote SHA-256 hashes matched the local files. The HTTPS home page now serves
the complete bilingual public site and the existing `/admin` route remained
HTTP 200 after the update.

The local customer backend (`customer-server.mjs`) and its ignored state file
were not uploaded. The public customer application therefore remains an
honest frontend preview until a production database, authentication, tenant
model, device-claim service, API queue and MQTT authorization layer are
implemented and reviewed. No DNS, broker, reverse-proxy or unrelated service
configuration was changed in this asset deployment.

## Production customer backend deployment — 2026-12-11

The historical preview statements above are superseded for the customer API:
the dedicated PostgreSQL database `smsrelay`, migrations `001_initial` and
`002_membership_rls_context`, forced tenant RLS, `smsrelay_api` role and the
isolated `smsrelay-customer-api.service` are active on the authorized server.
The existing HTTPS web service proxies `/api/v1/*` to the loopback API, and
the public dashboard now prefers those endpoints. Health, registration/session
flows and a two-tenant RLS test passed. The API still queues an outbox event;
the MQTT worker, device credential lifecycle and handset-delivery receipts are
not implemented yet.

## Admin panel repair — 2026-12-13

Repository review found that the admin service still published the retired
diagnostic `sms.test.send` version-2 envelope and subscribed to the retired
diagnostic result topic, while the current ESP32 panel-test firmware accepts
version-1 `sms.send` commands on its device-specific `/commands` topic and
publishes `sms.result` and `device.online` events on its device topics. The
service and browser panel have been aligned to that firmware contract. The
panel now records multiple distinct attempts, migrates the previous one-shot
state without discarding it, acknowledges device results, and requires an
explicit warning acknowledgement before any new send after an unknown
outcome. Its broker ACL is restricted to that device's command and event
topics. Commit `d0c6dd2` was deployed on 2026-12-13; `/admin` and its updated
script return HTTP 200, the unauthenticated status endpoint returns 401, and
the admin MQTT authentication and both device event subscriptions passed. No
MQTT command publish or SMS was made during deployment.
