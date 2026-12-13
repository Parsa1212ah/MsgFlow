# ESP32 firmware readiness — updated 2026-12-13

## Persistent device-service implementation — 2026-12-13

Added the opt-in `MSGFLOW_MQTT_DEVICE_SERVICE` profile to remove the five-minute
runtime limit from the prototype gateway. It waits for Wi-Fi and trusted time,
keeps MQTT/WSS reconnect enabled, retries a missing command subscription every
five seconds, emits `device.online` every 30 seconds, and keeps SMS commands
disabled until subscription and durable-result recovery finish. The SIM800C
SMS path still requires a valid device-scoped command and retains the durable
no-auto-resend journal. The bounded panel-test and SAFE_BOOT profiles remain
separate.

ESP-IDF 5.5.2 service build passed at 0xf9af0 bytes; 0x6510 bytes (about 2%)
remain in the current 1 MiB app slot. The SAFE_BOOT build also passed at
0x29420 bytes (84% free), and the separate panel-test profile built at 0xfa520
bytes (about 2% free). `npm test` passed 56/56; `tests/test_firmware.py` passed
its diagnostic/UART/AT host scenarios; the service PowerShell helper parsed.
No SMS command was sent.

Physical installation is **not verified**. Both normal and elevated attempts
to flash COM5 returned `PermissionError: Access is denied`; Windows did not
expose a serial-port device in the normal environment query. The physical
image was not read back, so its current mode is unknown. No Wi-Fi/MQTT service
session, heartbeat, reconnect, or handset test has been claimed for this build.
Next HIL gate: make COM5 available, flash/monitor the service profile, verify
the live worker receives 30-second presence updates for at least 10 minutes,
then test Wi-Fi and broker interruption/recovery without sending SMS.

The image still uses the existing 1 MiB factory partition and 2 MiB header
setting despite the earlier 4 MiB detection. It has no OTA slots and is only a
persistent engineering prototype. Secure ownership onboarding, per-device
credential rotation/revocation, continuous modem URC reception, partition
migration, OTA rollback and long-duration reliability testing remain open. No
server, DNS, broker, or reverse-proxy changes were made.

## Latest physical prototype result

The second live panel test submitted an 82-character Persian multipart SMS.
SIM800C returned `+CMGS` and final `OK` for both parts (TPDU lengths 153 and
49); the backend received `MODEM_ACCEPTED` and recorded one outbox publish.
The owner saw an incomplete message on an old keypad phone, noted the phone may
be responsible, and asked development to continue. Complete handset reassembly
is **unverified**. The production PDU encoder passed a new independent host
decode test of this vector and boundary lengths; no SMS was resent. The
temporary test session has been revoked. See [progress](progress.md).
The firmware now replays journaled results without modem access, validates the
server's application ack, and stores the ack in NVS. A server restart/replay
and a controlled ESP32 reboot both passed; after reboot, NVS reported no
pending results. No SMS was sent during this recovery test. Full evidence is in
[device result reconciliation](device-result-reconciliation.md).

An earlier opt-in customer panel-test run received one SMS command through the
public HTTPS API. The MQTT worker published it once and the modem result was
`OUTCOME_UNKNOWN`; at that time, the owner reported complete receipt. In the
later test recorded above, the old keypad phone displayed incomplete text.
Because those handset observations conflict and modem outcome evidence differed
between runs, full multipart handset reassembly remains unverified. The earlier
database state correctly remains `unknown` because no definitive modem
`+CMGS`/final `OK` record was captured for that command. No request was resent.

A long echoed PDU may have overflowed the bounded AT response line parser.
The SMS path now requires a successful `ATE0` before PDU mode. The revised
panel image built and flashed with hash verification; a fresh online event
confirmed Wi-Fi/TLS/MQTT reconnection. The active image also handles a strict
`device.ping` command without touching the modem. Its final 0xf92b0-byte
build was flashed with hash verification; the server returned
`status=pong, device_received=true` for the physical ESP32. The second SMS
captured definitive modem acceptance after `ATE0`, although handset display
remains inconclusive. SAFE_BOOT/default gates remain unchanged.

The last verified panel-test image had a five-minute window; an always-on
prototype service build is now available but not physically installed. That
build leaves about 2% free in its 1 MiB app partition and has no OTA slots. A
verified 4 MiB data-preserving partition migration,
durable lifecycle/reconnect,
secure retail provisioning/claiming and recovery testing are release blockers.
The point-in-time records below are retained as historical evidence.

## Current status

MsgFlow has a buildable ESP-IDF 5.5.2 firmware base for the approved ESP32 + SIM800C prototype. It is **not yet production-complete**. SAFE_BOOT remains the default configuration. The last known physical image was the opt-in customer panel-test profile; the current board image could not be read because COM5 was inaccessible. The modem and SMS paths remain engineering-prototype behavior.

## Implemented in this update

- Added one shared bounded SIM800C AT transaction engine in `firmware/esp32/components/board_support/sim800c_at_engine.c`. It owns UART1, serializes modem sessions, handles fragmented lines and the `>` prompt, recognizes `OK`/`ERROR`/`+CME ERROR`/`+CMS ERROR`, exposes sanitized response callbacks, and parses the `+CMGS` reference plus final `OK`.
- Routed the AT diagnostic and one-shot PDU SMS path through that engine instead of maintaining separate UART response parsers. The exact `AT` command is valid; command labels and raw modem output are kept out of logs.
- Holds the modem session lock across a multipart submission. The NVS journal is committed at the irreversible boundary before the firmware attempts Ctrl+Z. A reboot or uncertain UART result therefore cannot cause an automatic SMS retry.
- Distinguishes `MODEM_ACCEPTED`, `MODEM_REJECTED`, and `OUTCOME_UNKNOWN` in the panel test result path. Modem acceptance remains separate from handset receipt.
- Added host-mock transaction scenarios for AT, the CMGS prompt, successful `+CMGS`/`OK`, definitive modem rejection, missing `+CMGS`, and a failed journal boundary. These do not simulate RF, real UART electrical behavior, SIM registration, or SMS delivery.

Existing number normalization, UCS-2 PDU segmentation, SAFE_BOOT diagnostics, and one-shot journal behavior were retained. No modem reset, PWRKEY control, automatic boot-time SMS, or production command processor was added.

## Earlier implementation-stage verification (historical)

- ESP-IDF 5.5.2 `build-safe`: passed; 1 MiB app slot has 84% free.
- ESP-IDF 5.5.2 `build-at`: passed; 1 MiB app slot has 78% free.
- ESP-IDF 5.5.2 `build-sms`: passed; 1 MiB app slot has 76% free.
- ESP-IDF 5.5.2 `build-paneltest`: passed, but the image leaves only 3% of the current 1 MiB app partition free.
- `npm test`: 32 passed, 0 failed.
- `tests/test_firmware.py`: passed its host-mock UART/AT transaction cases. No physical hardware was involved.
- Physical COM5 read-only AT diagnostic on the refactored shared engine: `AT` returned OK, `AT+CPIN?` reported READY, `AT+CREG?` reported home registration (`stat=1`), `AT+CSQ` reported `rssi=15, ber=0`, and the diagnostic ended with `AT_DIAGNOSTIC_PASS`. The `ATI` identification was redacted. This verifies the bounded UART transaction path and current SIM/network readiness, not SMS delivery.
- Restored and observed the `build-safe` image on COM5 after the AT diagnostic. Captured SAFE_BOOT logs confirmed no UART/modem/network initialization and no hardware pin writes. The board output reported 4 MiB detected flash while the image remains configured for 2 MiB; no flash-size or partition setting was changed.
- Added a privacy-preserving directed scan to the MQTT diagnostic: it compares only the saved SSID, reports match count/RSSI, and never logs the SSID or unrelated nearby networks. `build-mqtt` passed at 960,048 bytes, leaving 8% in the current 1 MiB app slot.
- An earlier physical MQTT diagnostic attempt found zero APs and stopped before DNS/TLS/MQTT. After the user provisioned an available Wi-Fi network, a subsequent COM5 run loaded saved credentials from NVS, found one matching AP (`-61 dBm`), connected and received DHCP. Trusted-time sync passed; the certificate bundle validated the broker certificate; WSS MQTT 3.1.1 connected; the QoS 1 diagnostic publish received `PUBLISH_ACK`; firmware reported `MQTT_DIAGNOSTIC_PASS`. The 960,048-byte diagnostic image was flashed with hash verification; modem and SMS remained disabled. The bounded one-shot test intentionally stopped Wi-Fi after broker acknowledgement. The MQTT diagnostic image remains on the board; SAFE_BOOT was not flashed back.

The newer live tests described above supersede the earlier command-path and
modem-acceptance gaps. Continuous reconnection, secure retail enrollment,
delivery reports and complete multipart display remain unverified.

## Production blockers

1. **Cloud identity and command contract:** one physical prototype has a distinct
   device MQTT principal, exact topic ACLs, tenant-bound HTTPS commands, an
   outbox worker and result handling. Its ownership was set by a one-off audited
   operator action. Automated retail claim-code issuance, credential rotation,
   revocation and recovery, long-term command/result reconciliation and
   production lifecycle tests remain incomplete.
2. **Provisioning security:** current Wi-Fi setup is a lab SoftAP/HTTP flow and stores Wi-Fi credentials in ordinary NVS. A production onboarding build needs the approved device-claiming process, protected storage, physical-presence rules, and lifecycle handling.
3. **Flash and OTA layout:** prior board output detected 4 MiB physical flash, while the firmware image header is configured for 2 MiB. The current partition table still has one 1 MiB factory app and no OTA slots. The panel test image nearly fills that app partition. Do not enable OTA or change the flash-size setting until the exact board/flash is reverified and a data-preserving 4 MiB partition plan is reviewed.
4. **SIM800 receive and lifecycle path:** the shared engine currently collects recognized URCs only while a transaction is being read. There is no continuous RX worker, production modem state machine, durable inbound-SMS processing, or cloud acknowledgement/reconciliation for SIM-stored messages.
5. **Hardware validation:** the shared AT engine, MQTT/WSS path and current
   common-engine two-part SMS modem submission passed on COM5. Complete display
   on the old receiving handset was not established. Exact board/carrier
   markings and a safe 4 MiB partition/OTA migration still need evidence.

## Next milestones

1. Exercise MQTT reconnect and recovery under controlled Wi-Fi, DNS, and broker interruptions; the basic one-shot Wi-Fi/TLS/MQTT publish path now passed. No credential erase or flash-size change is needed.
2. Resolve multipart handset behavior with a modern phone or a network/handset
   PDU capture; do not infer delivery from `+CMGS` or automatically resend the
   second test. The host decoder already verified the device-generated PDU.
3. Evolve the versioned prototype command/result contract into durable
   production lifecycle handling, including device-side missed-result replay,
   device credential rotation and owner-controlled revocation.
4. Implement a continuous modem RX/URC task, typed SIM800C state machine, and durable inbound/outbound SMS journal against that contract; add host fault-injection tests around reset and reconnect boundaries.
5. Review the 4 MiB partition table and boot rollback plan, then implement signed OTA only after sufficient app slots and persistent journal capacity are proven.
6. Replace lab Wi-Fi provisioning with the approved secure browser onboarding design and test Wi-Fi loss, DNS loss, broker loss, power interruption, reset, and credential rotation.

The protocol/server, physical flash configuration, and production credential lifecycle are external dependencies. Until these gates are closed, the deliverable is an engineering prototype firmware foundation, not a finished production device image.

## Customer command integration status — 2026-12-12

The customer API and MQTT worker define local `sms.send` and `device.ping` command paths with sanitized results. A separate opt-in ESP32 `device.ping` profile validates an inbound, unexpired ping and publishes its PONG result over the MAC-scoped MQTT topic; the customer panel can poll the matching command status. The implementation state below supersedes the earlier customer SMS integration notes in this report.

### Current implementation update — 2026-12-12

The ESP32 `MSGFLOW_MQTT_SMS_TEST` profile now implements the customer's version-1 `sms.send`/`sms.result` contract. It receives dynamic Iranian E.164 recipients and bounded text, checks five-minute expiry, sends UCS-2 PDU segments through the existing AT engine, and reports sanitized modem result events. It emits `device.online` on broker connect and every 30 seconds in the bounded session so the worker can refresh claimed-device presence. The worker serializes SMS dispatch per device.

The firmware stores a 32-entry journal of active command/event IDs, expiry and result state. It does not persist recipient or message text. It durably reserves each command and commits the irreversible boundary before Ctrl+Z; any replay of a command ID reuses the saved outcome, and post-boundary uncertainty never resends. API idempotency rejects changed-content reuse of an idempotency key. This is a bounded test implementation, not a production modem lifecycle or full-time firmware service.

Verification: ESP-IDF 5.5.2 panel-test build passed at 0xf8d10 bytes, with only 3% free in the current 1 MiB app partition. The default SAFE_BOOT build also passed at 0x29410 bytes, with 84% free. `npm test` passed 49/49 and `tests/test_firmware.py` passed its diagnostic/UART/AT host scenarios. The image was not flashed; no broker command, modem operation, SMS, or handset receipt was tested in this update. The existing user-confirmed SMS receipt pertains to an earlier firmware revision only. Migration 004, worker login/service, per-device MQTT credentials/ACLs and server worker remain undeployed. SAFE_BOOT/default behavior is unchanged.
