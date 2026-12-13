# MQTT staging validation

Date: 2026-12-08

## Latest firmware service-profile status — 2026-12-13

The previous customer SMS firmware profile had an intentional five-minute
window; it stopped MQTT and Wi-Fi at expiry. A separate persistent prototype
profile is now implemented and builds with ESP-IDF 5.5.2. It uses WSS/TLS,
30-second MQTT keepalive and device presence events, automatic MQTT reconnect,
five-second subscription retry, trusted-time retry, and the same durable
SMS-result journal. No SMS is sent at boot or automatically retried.

The service image (`0xf9af0` bytes) built successfully, but flashing COM5 failed
in both normal and elevated attempts with `PermissionError: Access is denied`.
No serial log or live service-session evidence was obtained. Therefore the
successful staging-broker checks below remain historical checks of prior
images; they do not prove that the new persistent image is running or that its
reconnect behavior passed physical testing. No server, DNS, broker, ACL or
reverse-proxy configuration was changed in this firmware update.

## Scope

This validation covers the private Mosquitto broker installed for SMSRelay
staging on the Aschkan server. It is not a production broker or device
provisioning service. Devices use MQTT 3.1.1 over WSS at
`wss://mqtt.smsrelay.ir:443/mqtt`, routed by the existing HTTPS reverse proxy
to a loopback-only Mosquitto listener.

## Server configuration

- MQTT listeners: existing local `127.0.0.1:1883` plus WebSocket listener
  `127.0.0.1:9001`
- Public WSS: existing reverse proxy on HTTPS 443, dedicated route for
  `mqtt.smsrelay.ir`, forwarding WebSocket Upgrade to `127.0.0.1:9001`
- TLS: terminated at the reverse proxy using the existing `smsrelay.ir`
  wildcard certificate and verified by the device CA bundle
- Anonymous clients: disabled
- Test identity: stored in the server-only password file (not committed)
- Allowed topic namespace: `smsrelay/v1/devices/device-test/#`
- Other-device namespace: explicitly denied in the current staging ACL
- DNS: `mqtt.smsrelay.ir` A record points to the server public address
- No public broker port or gateway port-forward is configured

PostgreSQL 17 is also installed as a private local cluster and remains bound
to `127.0.0.1:5432`; application database/schema provisioning is still a
backend milestone.

## Results

| Check | Result |
| --- | --- |
| Broker service active | PASS |
| Authenticated QoS 1 publish/subscribe on allowed topic | PASS |
| Invalid credentials rejected | PASS (Mosquitto rc=5) |
| Cross-device ACL delivery | PASS (message dropped) |
| Public TLS/WSS handshake at `mqtt.smsrelay.ir:443/mqtt` | PASS (HTTP 101, MQTT subprotocol negotiated) |
| Authenticated MQTT CONNECT through reverse proxy | PASS (CONNACK accepted) |
| Authenticated QoS 1 publish through reverse proxy | PASS (PUBACK received) |
| Existing `smsrelay.ir` HTTPS route | PASS (HTTP 200, certificate verified) |
| Existing `shoppix.ir` HTTPS route | PASS on server-side route check (HTTP 200, certificate verified) |
| Public native MQTT/TLS listener on 8883 | DISABLED |
| Additional public MQTT port / port-forward | NOT REQUIRED |
| MQTT via WSS from ESP32 | PASS (TLS verified; QoS 1 PUBACK received) |
| ESP32 MQTT diagnostic physical run | PASS on COM5; SAFE_BOOT restored afterward |
| ESP32 connectivity | Wi-Fi, DHCP, SNTP, WSS/TLS and MQTT publish all passed |

The test identity is for broker smoke testing only. Device provisioning must
create a unique identity/ACL per physical ESP32 and must not reuse it.

## Current external reachability gate

The device connects to public TCP 443 using WSS. The reverse proxy selects the
exact `mqtt.smsrelay.ir` route and tunnels the WebSocket Upgrade to the broker
listener bound to loopback. An external workstation received HTTP 101, then an
authenticated MQTT CONNECT and QoS 1 publish completed through this route with
CONNACK and PUBACK. No customer-router or additional public server
port-forward is needed. Existing `smsrelay.ir` and `shoppix.ir` routes also
returned HTTP 200 in the server-side route checks. This validates those tested
routes, not every service on the host. The staging password must never be
embedded in committed firmware.

## Earlier ESP32 Wi-Fi test failures

The current Wi-Fi image rebuilt successfully (`msgflow_phase_a.bin`, 13% app
partition free) and was flashed to the verified ESP32 on `COM5`. `esptool`
identified an ESP32-D0WDQ6 revision 1.0 with MAC `ec:94:cb:6d:73:80`, and
verified bootloader, application and partition-table hashes.

The serial monitor then showed the image booting and finding saved Wi-Fi
credentials, but association failed five times with reason `201` and ended in
`RETRY_EXHAUSTED`. No DHCP, DNS or HTTPS step was reached. This is a physical
Wi-Fi failure for the current network state, not an MQTT result.

The Wi-Fi image used for this run logged `mqtt_tls: client_not_implemented`
and did not attempt MQTT. Combined with the server's loopback-only, non-TLS
listener, a physical ESP32 MQTT test was not possible with that image.

Those association failures were resolved in the subsequent physical run
recorded below. On 2026-12-08 the provisioning profile also connected using
the saved credentials, obtained DHCP, synchronized time and resolved
`MsgFlow.relaynode.ir`. Its HTTPS probe failed TLS with `-0x2700`; this did not
prevent the separate MQTT profile from verifying the broker certificate and
completing WSS.

## ESP32 MQTT/TLS diagnostic image

The repository now contains a separate `MSGFLOW_MQTT_TEST` profile in
`firmware/esp32`. It is intentionally opt-in and mutually exclusive with the
SAFE_BOOT, Wi-Fi, AT and SMS diagnostic profiles. The image requires local
SSID/password and broker credentials in ignored `sdkconfig.mqtt`, rejects
plaintext broker URIs, synchronizes trusted time with a bounded SNTP wait,
attaches the ESP-IDF certificate bundle, connects with MQTT 3.1.1, publishes
one configured health payload at QoS 1, waits for the broker `PUBLISH_ACK`, and
then shuts down. It never logs credentials or the
payload and does not implement production registration, durable queues or
automatic SMS command handling.

The MQTT firmware uses WSS at `mqtt.smsrelay.ir:443/mqtt`; the prior
`mqtts://...:8883` configuration was removed because it required a separate
public listener. On 2026-12-08 the MQTT image was flashed to the ESP32 on COM5.
The physical log showed Wi-Fi association and DHCP, SNTP `PASS`, ESP-IDF
certificate-bundle validation, `event=CONNECTED protocol=mqtt3.1.1
transport=wss tls=verified`, and `event=PUBLISH_ACK` for the diagnostic QoS 1
publish. The firmware reported `diagnostic=PASS broker_publish_ack=true` and
stopped its network tasks. SAFE_BOOT was then flashed back and its boot log
confirmed modem, Wi-Fi and MQTT initialization disabled.

This verifies one staging-broker publish from the physical ESP32. It does not
validate production device enrollment, persistent sessions, command delivery,
SMS execution or handset receipt. The test uses local staging credentials and
does not log the credential or payload. Exact build/flash instructions and
fail-closed configuration remain in the firmware README above.

## Local panel to ESP32 one-shot SMS test

On 2026-12-08 the loopback-only panel bridge in `web/test-server.mjs` at
`http://localhost:4173/app.html#send` connected to the staging broker over WSS
and subscribed to its test-result topic. One command was submitted to the
same local endpoint used by the panel's explicit-confirmation form; the browser
form itself was not automated in this run. The broker returned PUBACK for the
fixed diagnostic topic command with an administrator-selected message. The ESP32 on
COM5 joined Wi-Fi, obtained DHCP, synchronized time, validated the TLS
certificate, connected to MQTT, and received the command after its command
subscription was acknowledged. The SIM800C passed AT/SIM/network preflight and
accepted both UCS-2 PDU parts with `+CMGS` references and final `OK` responses.
The device then published the `MODEM_ACCEPTED` result and received a result
PUBACK. The panel state was `modem_accepted`; `receiptVerified` remained false.

This confirms command execution through the local test bridge and modem
acceptance only. Receipt and correct multipart reassembly on the destination
phone were not independently checked during this run. The test server is not a
customer backend, has one attempt per process, binds only to loopback, and uses
the persistent device-side `msgflow_panel` journal to refuse replays. The
test image was replaced with the separate SAFE_BOOT image afterward; its boot
log confirmed no modem commands, Wi-Fi, MQTT, or credentials were initialized.
The test binary fit the existing 1 MiB app partition, but left approximately
3% free; this is a capacity warning for future firmware growth, not a change to
the approved 2 MiB image-header configuration.

## Admin-only domain test panel preparation

The project now includes a separate `/admin` service design for the existing
`smsrelay.ir` host. It uses a dedicated broker principal restricted to the
diagnostic command and result topics, a durable server one-shot journal, and a
versioned device journal (`msgflow_panel3`) for one additional authorized
attempt without clearing saved Wi-Fi credentials or the earlier journal. Its
HTTP flow is covered by mocked MQTT and authentication tests. No real SMS was
sent by this panel implementation. The device must be flashed with the new
opt-in panel-test build and its MQTT subscription verified before the operator
can submit; SAFE_BOOT remains the default. Domain activation is pending until
the server SSH/HTTPS endpoint is reachable again.

## Website send-path correction — 2026-12-08

Investigation found the customer send page calling the loopback test API on
the public static site, where that API was absent. The source now discovers
the authenticated admin entry point and directs the operator to `/admin`.
The admin UI continuously refreshes status without clearing confirmations and
locks submission when connection status is unavailable or the send outcome is
uncertain. Durable-state validation, result correlation and final-result
preservation are covered by regression tests, as is missing-asset recovery.

`npm test`: **24 passed, 0 failed** (host-side HTTP, simulated MQTT, UI DOM/event
fixtures, number normalization and SMS segmentation). `node --check` passed
for the changed browser/server JavaScript. The browser tools failed to start,
so browser rendering and device execution were not verified in this run.
There was no new physical SMS or firmware flash. Prior physical test records
above remain separate evidence.

DNS still points to `86.104.83.239`; HTTPS/443 and SSH/1222 checks timed out.
The owner subsequently confirmed Aschkan is offline. The private replica has
no broker and was not substituted. No production service was changed. The
remaining work is deployment, dedicated broker authorization, physical-device
subscription verification, then one authorized SMS with separate handset
receipt confirmation. Customer authentication, claiming and arbitrary SMS
sending are still outside this diagnostic implementation.

## Final server activation and physical SMS confirmation — 2026-12-08

The Aschkan server later came online and the prepared admin-only service was
installed at `/home/aschkan/Desktop/smsrelay-admin-service`. The existing
`smsrelay.ir` reverse-proxy route already targeted loopback port 8102; the
service now binds there. DNS, reverse proxy, TLS termination, and unrelated
services were left unchanged. The service runs under systemd using Node 22;
its environment is server-only. The dedicated `smsrelay-panel-admin` broker
identity has an ACL limited to the diagnostic command and result topics. The
broker session and `/admin` status checks succeeded; unauthenticated status
returned HTTP 401. Public HTTPS `/`, `/admin`, and `/api/test-config` returned
HTTP 200.

An authorized one-shot command was submitted through the authenticated admin
panel to the physical ESP32 on COM5. The broker returned command PUBACK; the
device log showed Wi-Fi, SNTP, WSS/TLS validation and command subscription
acknowledgment, then command receipt. SIM800C reported SIM ready, home network
registration and signal, and `+CMGS` plus final `OK` for each of the two
UCS-2 PDU parts. The ESP32 published `MODEM_ACCEPTED`; the result publication
received PUBACK. The operator then confirmed the SMS arrived on the destination
phone. This is a verified physical receipt for this one test.

The admin server and device one-shot journals are consumed. No resend was
attempted. The local admin login is stored in ignored `web/.admin-credentials.txt`;
it must remain private and untracked. The admin panel is an engineering
diagnostic only. Customer authentication, device ownership/claiming, tenant
isolation, durable general-purpose commands, and customer SMS sending remain
future backend work.

The test firmware was built successfully with ESP-IDF 5.5.2 and fit the
existing 1 MiB application partition (approximately 3% free). No flash
capacity setting was changed. The SAFE_BOOT image was then rebuilt and flashed
to COM5. Its serial log confirmed modem commands, UART1, Wi-Fi, MQTT, and
credential access disabled; NVS was not erased.

## Editable administrator message — 2026-12-08

The admin form now exposes the SMS body as an editable textarea. The destination
remains fixed by server configuration. The authenticated POST validates the
message as non-empty, no more than 512 UTF-8 bytes, without NUL or non-BMP
characters, then publishes MQTT command version 2 with the message field. The
ESP32 panel-test firmware parses that field, passes it to the existing UCS-2
PDU encoder, and keeps the same bounded timeout, Ctrl+Z boundary, journal and
no-resend behavior. The result event is also version 2.

The live admin asset was updated and verified over HTTPS (`admin.js` HTTP 200
with the editable-message marker). A fresh `msgflow_panel3` image was built,
flashed to COM5, and used for one authorized edited-message attempt. Wi-Fi,
SNTP, WSS/TLS, MQTT subscription, SIM readiness, home registration and signal
preflight all passed. SIM800C accepted the PDU prompt and the firmware sent
Ctrl+Z once, but no `+CMGS` or final `OK` arrived before the bounded result
timeout. The device therefore committed `OUTCOME_UNKNOWN`, published that
result, and did not retry. Handset receipt is not verified for this attempt.

The panel-test image was then replaced with the SAFE_BOOT image without
erasing NVS. SAFE_BOOT was restored to keep modem, Wi-Fi, MQTT and credential
access disabled. The server and device one-shot journals for this attempt are
consumed; do not clear them or resend without a separate engineering review.
