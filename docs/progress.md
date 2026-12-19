# Progress report

## Local mobile login and required profile (not deployed)

Added a local phone OTP flow using the admin-selected site device, a loopback-only service token, bounded single-use challenges, and server-side gating until name, family name, father's name, birth date, activity area, and a private national card image are saved. The admin bridge does not replay uncertain SMS publishes. New tests cover normalization, OTP replay/rate limits, selected-device routing, profile gating, and card validation. The production PostgreSQL customer API is unchanged and still requires its own migration and security work before this flow can be deployed. See [local setup and limitations](local-phone-onboarding.md).

## 2026-12-13: persistent ESP32 device-service profile

Implemented a separate always-on prototype profile to address the observed
disconnect after five minutes. The previous `MSGFLOW_MQTT_SMS_TEST` profile
deliberately stopped Wi-Fi and MQTT when its 300,000 ms window expired. The new
`MSGFLOW_MQTT_DEVICE_SERVICE` profile keeps the station and WSS MQTT client
active, waits for Wi-Fi/trusted time to recover, relies on the MQTT client's
reconnect loop, retries command subscription every five seconds, and publishes
`device.online` every 30 seconds. SMS remains gated behind a valid, unexpired,
device-scoped command and completed journal reconciliation. Stored modem
results may be replayed; SMS itself is never automatically resent. SAFE_BOOT
and bounded diagnostic profiles remain separate. No server, DNS, broker or
proxy changes were made.

Added `deviceservice.ps1` and ignored per-device `sdkconfig.device-service` so
the new runtime uses local Wi-Fi settings and requires an MQTT principal
different from the shared diagnostic account before flashing. Board and modem
wiring safety gates remain required. Documentation now distinguishes the
persistent prototype from production readiness and records the existing
partition/OTA limits.

ESP-IDF 5.5.2 service image built successfully at 0xf9af0 bytes, with 0x6510
bytes (about 2%) free in the current 1 MiB app slot. The panel-test profile also
built at 0xfa520 bytes. SAFE_BOOT built at 0x29420 bytes (84% free). `npm test`
passed 56/56; `tests/test_firmware.py` passed its host-mock AT/UART scenarios;
the new PowerShell helper parsed successfully. These checks do not prove
physical connectivity.

Flashing the service image to COM5 was attempted twice, including an elevated
attempt; both failed with `PermissionError: Access is denied`. The normal
Windows serial-port query returned no devices. No flash write completed, no
serial log was collected, and no SMS was sent. The active device image and live
MQTT presence therefore remain unverified. Next HIL step is to make the ESP32's
COM port available, flash/monitor this profile, verify worker presence updates
for at least 10 minutes, then exercise Wi-Fi/broker loss and recovery without
issuing SMS.

## 2026-12-13: durable result acknowledgement HIL

Implemented firmware journal v2 with a data-preserving migration from v1,
result replay over the device event topic, strict `sms.result.ack` validation,
and a durable NVS acknowledged phase. Unacknowledged results survive command
expiry; only expired acknowledged entries are pruned. A full/corrupt journal
fails closed. The device does not call SIM800C during recovery, holds new SMS
commands until database acknowledgement, and now sends `device.online` only
after journal recovery.

The panel-test image built at 0xf9fd0 bytes (0x6030 free in the current 1 MiB
app slot), was flashed to COM5 and verified by esptool hashes. The physical
device replayed a pre-existing result. The worker logged a duplicate
`MODEM_ACCEPTED` event and `result_ack=broker_accepted database_committed=true`.
Firmware logged `result_ack=RECEIVED`, `result_ack=JOURNALED` and recovery
complete. A later replay showed `pending count=0`. After restarting the worker
with the prototype ack switch enabled, the ESP32 was reset; it rejoined Wi-Fi,
passed SNTP and TLS validation, subscribed to its device topic, read
`pending count=0` from NVS and only then published `device.online`. No new SMS
command was sent and no modem submission occurred during this HIL test. The
server switch remains enabled for this prototype.

Verification: panel-test build passed at 0xf9fd0 bytes; SAFE_BOOT build passed
at 0x29420 bytes (84% free). `npm test` passed 51/51; `tests/test_firmware.py`
and the independent PDU decoder test passed. The older AT/PDU HIL evidence for
the second SMS is above; this recovery HIL did not test a new SMS. The panel
image remains a five-minute prototype with no OTA capacity.

## 2026-12-13: second live SMS and multipart investigation

With the opt-in panel-test image on the physical ESP32 at COM5, one new
82-character Persian message was submitted through the public HTTPS API. The
outbox published the command once. Serial output recorded both PDU-mode parts:
`AT+CMGS=153` and `AT+CMGS=49`, each followed by a distinct `+CMGS` reference
(99 and 100) and final `OK`. The device reported `MODEM_ACCEPTED`; the database
stored `accepted`. The owner reported receiving an incomplete display on an old
keypad phone, then said the phone may be the cause and asked to proceed as if
the text arrived correctly. **Full handset reassembly is still unverified.**
Modem acceptance does not establish delivery or rendering of both parts.

A read-only database check found the complete 82-character message including
`تست دوم.`, one published outbox event with one attempt, and no server-side
segment rows (the prototype sends whole text for device-side PDU encoding).
The production C PDU encoder was compiled and its output independently decoded
for this message and 70/71/134/135-character boundaries. The test verified
UCS-2 text reassembly, 6-byte concatenation headers, same reference and correct
part numbers, TPDU lengths and the 140-octet user-data limit. It passed on the
host; it cannot measure carrier delivery or old-phone compatibility. No repeat
SMS was sent. The temporary owner test session was revoked and its cookie
removed. A modern-phone or SMS PDU capture is needed to resolve the handset
display uncertainty without guessing.

The customer worker now accepts a late valid device result when the message
was marked `unknown` solely because broker acknowledgement was uncertain or
the command expired after dispatch. It leaves definitive outcomes and a modem
`MODEM_OUTCOME_UNKNOWN` untouched. Local Node tests passed 49/49, the worker
syntax check passed, and the changed file was installed on the server with a
byte-for-byte SHA-256 match and an on-server backup. The worker and API services
were active after restart. A controlled delayed-result test is still needed
before that rare branch's live behavior can be claimed.

A separate application-level `sms.result.ack` publisher is now staged behind
the default-off `SMSRELAY_RESULT_ACKS_ENABLED` switch. Host tests verify that
the worker commits before ack, reacks identical duplicates, suppresses acks
for rejected events and preserves committed results on ack-publish failure.
The staged code was installed on the server with a matching SHA-256 hash and
the worker restarted active; its flag remains off. Firmware journal
acknowledgement and result replay must be implemented and tested before
enabling this protocol.

## 2026-12-13: live customer SMS path and physical receipt

Backed up the dedicated `smsrelay` PostgreSQL database on the authorized
Aschkan server, applied migrations 004 and 005, and started the separate
customer MQTT worker. The worker has its own database/MQTT principals; the
physical prototype has a distinct device MQTT principal and exact topic ACLs.
The ESP32 MAC on COM5 matched the registered device UID. A one-off audited
operator claim associated that prototype with the owner's organization; it is
not the retail claim-code flow.

The first HTTPS send request failed with database check violation `23514`.
Inspection showed that the baseline E.164 regex used two literal backslashes;
the failed transaction created zero message rows. Migration 005 corrected the
constraint. A short-lived audited owner test session then submitted the same
idempotency key once through `https://smsrelay.ir/api/v1/messages` (HTTP 202).
The outbox published once, the device returned `OUTCOME_UNKNOWN`, and the
database stored `unknown` with `MODEM_OUTCOME_UNKNOWN`. The owner separately
confirmed that the complete Persian multipart SMS reached the destination
phone. No automatic resend occurred. The test session was revoked and its
temporary cookie deleted.

The opt-in ESP-IDF panel-test firmware was rebuilt to require `ATE0` before
PDU submission because an echoed long PDU may overflow the bounded AT response
line buffer. This is a plausible cause, not a confirmed root cause. That image
built and flashed with hash verification; a subsequent `device.online` event
confirmed Wi-Fi/TLS/MQTT reconnection. The panel image then gained a strict,
SMS-free `device.ping` handler and was rebuilt at 0xf92b0 bytes and flashed
with hash verification. The live HTTPS ping route returned `status=pong` and
`device_received=true` for the physical device. A UUID/text parameter type
conflict in ping-status SQL was fixed and verified under the API database role
before deployment. At that point no second SMS had verified the modem-status
correction; the later test is documented at the top of this report.
`npm test` passed 49/49 and
`node --check web/app.js` passed. The customer frontend now keeps production
account/message/API-key state in memory rather than browser `localStorage`.
The frontend revision was copied to the existing public site with a dated
backup; its SHA-256 matched a fresh HTTPS download from `smsrelay.ir/app.js`.

The server root volume had roughly 1.5 GB free (97% used) at the deployment
check. The current firmware remains a five-minute diagnostic window, the 1 MiB
app slot is 97% full, and retail provisioning/claiming, credential lifecycle,
OTA, recovery, rate limiting, backup restore, and carrier/device failure tests
remain production gates. The historical entries below describe their own
earlier point-in-time state.

## 2026-12-12: live MQTT diagnostic passed

After the user completed the SoftAP Wi-Fi setup, the MQTT-only diagnostic loaded the saved credentials from NVS. The first provisioning STA check received DHCP but timed out waiting for SNTP and reopened the setup AP. A subsequent run found the configured AP (`matching_ap_count=1`, strongest RSSI `-61 dBm`), connected and received DHCP. SNTP then passed; the certificate bundle validated the broker certificate; WSS MQTT 3.1.1 connected; a bounded QoS 1 health publish received `PUBLISH_ACK`, and firmware logged `MQTT_DIAGNOSTIC_PASS`.

The MQTT diagnostic image (ESP-IDF 5.5.2, 960,048 bytes, 8% free in the current 1 MiB app slot) was flashed and verified on COM5. SMS and modem operation were disabled; only the diagnostic payload was published. The one-shot task then intentionally disconnected Wi-Fi and returned. This verifies the saved Wi-Fi credentials, trusted-time sync, broker TLS/WebSocket/MQTT connection, and QoS 1 broker acknowledgement. It does not verify production device enrollment/ACLs, a dashboard event, command delivery, SMS, or persistent reconnection. The MQTT diagnostic image remains on the board; SAFE_BOOT was not flashed back per the user's instruction.

## 2026-12-12: shared SIM800C AT engine and readiness review

Added the shared bounded UART1 AT transaction engine and connected the finite AT diagnostic and one-shot PDU SMS test to it. The engine recognizes modem terminals, CMGS prompt/reference/OK, preserves the no-retry rule after Ctrl+Z, and commits the NVS submission boundary before attempting Ctrl+Z. The panel test can report a definitive modem rejection separately from an unknown outcome. SAFE_BOOT remains the default. The opt-in read-only AT diagnostic was flashed to COM5 and physically passed; SAFE_BOOT was then flashed back and its no-peripheral/no-network startup was captured.

Verification: ESP-IDF 5.5.2 builds passed for SAFE_BOOT, AT diagnostic, one-shot SMS, and panel-test profiles. The panel-test image uses 97% of the current 1 MiB app slot. `npm test` passed 32/32 and `tests/test_firmware.py` passed its host-mock AT/UART scenarios. Physical read-only AT results: AT OK, CPIN READY, CREG home (`stat=1`), CSQ `rssi=15, ber=0`; SAFE_BOOT was restored and observed after that run. An earlier MQTT attempt found no matching saved AP and stopped before DNS/TLS/MQTT; this was superseded by the successful live retest documented above. The current-engine PDU SMS test still needs a separately authorized HIL run and handset delivery confirmation.

Production remains blocked on unique device credentials and broker ACLs, a matching tenant-scoped cloud command/result contract, secure Wi-Fi provisioning, continuous modem URC/inbox processing, and an OTA-capable flash layout. The board previously reported 4 MiB physical flash while the image remains configured for 2 MiB; flash settings and partition layout were not changed. Details and milestones: [firmware production readiness](firmware-production-readiness.md).

## 2026-12-03: physical HTTPS stack failure identified

The provisioning Wi-Fi image was flashed to the verified ESP32 on COM5. Wi-Fi+association, DHCP, SNTP and DNS all passed for `MsgFlow.relaynode.ir`, but the+main FreeRTOS task overflowed when the HTTPS/TLS request began. The failure was+reproducible before any HTTP response, so no HTTPS PASS is claimed. The Wi-Fi+and provisioning profiles now raise the ESP-IDF main task stack to 8192 bytes;
the image must be rebuilt and retested before judging the server or certificate.

## 2026-12-03: Wi-Fi recovery button validated

Added the GPIO33 normally-open button flow to the provisioning image. A short
press restarts the device; a held press for 10 seconds erases only the
`msgflow_wifi` NVS namespace and restarts into the existing SoftAP setup.
Physical validation was completed: the setup SSID appeared, credentials were
entered from a phone, and the ESP32 restarted and reconnected to the new Wi-Fi
(`Manzel`, IP `192.168.1.11`). DNS then resolved `MsgFlow.relaynode.ir` to
`86.104.83.239`. HTTPS result was not claimed because a definitive PASS line
was not captured in the final serial sample.

## 2026-12-03: physical TLS failure traced to modem interception

The Wi-Fi diagnostic was built and flashed to the ESP32 on COM5 without erasing
NVS. Association, DHCP, SNTP and DNS passed. The ESP32 resolved the official
hostname to Nexus (`188.212.243.217`), but the TLS peer certificate received on
port 443 was not a RelayNode certificate: it had subject `CN=mediarouter.home`
and issuer `CN=root.home, emailAddress=mobile@huawei.com`. Mbed TLS correctly
rejected it with hostname-mismatch and untrusted-issuer flags. The modem's
read-only status endpoint reported Huawei/MobinNet, connected status `901`,
active SIM, signal 5/5, and operator DNS servers `10.104.88.8` and
`10.104.88.9`. This is transparent HTTPS interception or captive-portal
redirection on the ESP32's network path, not a RelayNode server-chain failure.

TLS verification remains enabled; no Huawei certificate was trusted and no
insecure bypass was introduced. Physical HTTPS success remains pending until
the modem/operator path delivers the real RelayNode certificate (or the board
is tested on a different unrestricted Internet connection). The diagnostic now
logs the numeric DNS result to make future endpoint-path comparisons explicit.

## 2026-12-02: explicit ISRG Root X2 firmware trust preparation

The physical ESP32 passed Wi-Fi association, DHCP and DNS for
`MsgFlow.relaynode.ir`, but ESP-IDF 5.5.2's legacy certificate-bundle verifier
rejected the independently verified X2-terminated server chain on all three
bounded attempts. Firmware now embeds the official self-signed ISRG Root X2 CA
and configures this HTTPS request with `cert_pem`/`cert_len`, without the legacy
bundle callback, leaf pinning, hostname bypass or other insecure TLS option.
Mbed TLS date validation is enabled and a bounded SNTP step fails closed before
HTTPS if trusted wall time cannot be established. Intentional `esp_wifi_stop()`
no longer causes a reconnect attempt. Physical HTTPS retesting is pending; no
flash or new hardware pass is claimed here.

Verification passed with 11 TypeScript tests, 19 existing firmware/UART host
scenarios and 22 Wi-Fi/time/TLS/DNS/HTTP host scenarios. The ESP-IDF 5.5.2
Wi-Fi image built and linked from the existing `sdkconfig.wifi` at `0xddd50`
bytes (13% of the current 1 MiB app partition free), with certificate-date
validation enabled. The image was not flashed.

## 2026-12-02: verified server target and Wi-Fi diagnostic hardening

Recorded `MsgFlow.relaynode.ir` as the configurable official server hostname.
User-supplied platform evidence reports DNS answers for both cluster servers,
HTTP 200 from both and a valid RelayNode wildcard certificate; this is server
readiness for the HTTPS diagnostic, not ESP32 hardware evidence or MQTT broker
readiness. Added a dedicated server-integration checklist without choosing a
broker port, credentials, client certificate, topics or broker implementation.

Review found the existing HTTPS client enabled the ESP-IDF certificate bundle
in sdkconfig but did not attach it to the request. The diagnostic now attaches
the bundle, requires normal TLS chain/hostname validation and treats only 2xx
HTTP responses as success. The server DNS hostname is separately configurable
and no IP is hardcoded. DNS/HTTPS tests retry three bounded times with five-second
delays to cover temporary internet restoration. Authentication disconnects stop
immediately; temporary disconnects use exactly five reconnect attempts, fixing
the previous post-increment off-by-one. Startup logs now identify the Wi-Fi
diagnostic as pending instead of calling Wi-Fi unimplemented.

No ESP32 was flashed, no physical Wi-Fi/HTTPS test was claimed, and MQTT remains
unimplemented.

Verification on ESP-IDF 5.5.2 completed for all four build profiles: SAFE_BOOT
(`168976` bytes), Wi-Fi diagnostic (`951392` bytes), Wi-Fi provisioning
(`973808` bytes), and SMS diagnostic (`251152` bytes). Host suites passed 11
web tests, 19 firmware tests, and 18 Wi-Fi connectivity tests. No image was
flashed and no physical ESP32, SIM800C, Wi-Fi, HTTPS, or SMS result is claimed.

## 2026-12-02: first-boot SoftAP configuration page

Implemented an opt-in prototype provisioning image. With no saved credentials it creates a unique-suffix WPA2 `MsgFlow-Setup-XXXX` AP, serves a bounded mobile-friendly form at `http://192.168.4.1`, validates URL-encoded SSID/password fields, commits them to NVS without logging values, and restarts. Subsequent boot loads the saved credentials and runs the existing STA/DHCP/DNS/HTTPS diagnostic. SAFE_BOOT, UART1, SIM800C, SMS and MQTT behavior are unchanged.

Build verification: ESP-IDF 5.5.2 provisioning image passed at `0xd6c80` bytes (16% of the current 1 MiB app partition free). Physical AP/page/save/restart/STA behavior is NOT RUN. The HTTP page and unencrypted NVS are explicitly lab-only; production onboarding security gates remain pending.

## 2026-12-02: Wi-Fi hardware log diagnosis

User-supplied Wi-Fi image output confirms the opt-in image booted and reached the Wi-Fi test, but ESP-IDF rejected initialization with `ESP_ERR_NVS_NOT_INITIALIZED` (`wifi osi_nvs_open fail ret=4353`) before association, DHCP, DNS or HTTPS. Added explicit bounded `nvs_flash_init()` to the Wi-Fi path with sanitized logging and no automatic erase. This is a firmware prerequisite fix; the supplied run is not evidence of router, internet, DNS or HTTPS behavior.

## 2026-12-02: opt-in ESP32 Wi-Fi internet preparation

Added a separately gated ESP-IDF station-mode diagnostic. It keeps Wi-Fi credentials in ignored local `sdkconfig.wifi`, reports association/disconnection reasons and DHCP IP/netmask/gateway, retries temporary disconnects with a bounded limit, and performs a configurable HTTPS probe after IP acquisition. The default probe URL is the official future hostname `MsgFlow.relaynode.ir`; no IP is hardcoded and no MQTT client, broker, credentials or certificate was invented. SIM800C UART1 and validated SMS code remain unchanged.

Verification: Wi-Fi image built successfully with ESP-IDF 5.5.2 (`0x29320`, 84% app partition free); no credentials were supplied, flashed or tested on physical hardware. Node tests remain 11/11. Hardware internet access, DNS and HTTPS results are pending. Server prerequisites are documented in `firmware/esp32/README.md`.

## 2026-12-01: hardware-test preparation and diagnostic hardening

Reviewed local history and GitHub main at 9e6d5c0, current ESP-IDF sources/configs,
hardware authority and previous UART/AT/SIM/registration/CSQ evidence. Kept
ESP32 + SIM800C, UART1 GPIO25/26, ESP-IDF, SAFE_BOOT and existing one-shot NVS
policy. Wi-Fi and MQTT over TLS remain planned.

Fixed verified paths: AT+CSQ could pass on OK without a valid signal response;
it now requires valid RSSI/BER and labels 99 unknown. UART install failure no
longer deletes a driver it did not acquire or resets its pins. SMS UART-open
failure now clears the static encoded payload workspace. Added 19 host C
regression scenarios using actual diagnostic/UART code with mocked responses.

Added the practical hardware checklist, setup/build/flash/monitor commands,
completed evidence, pending send/receipt/recovery tests and inbound-SMS blocker.
Updated ESP-SIM/RelayNode identity and exact MsgFlow.relaynode.ir hostname.
Replaced a tracked literal SMS destination with local input and synthetic test
fixtures. Credential-pattern inspection of 112 historical blobs and current
files found no private-key/token/password matches; this is a pattern-based
check, not a guarantee. The historical destination remains in existing commits;
no history rewrite or force-push was performed.

Verification: npm test 11/11; host C regression scenarios 19/19. ESP-IDF 5.5.2
SAFE_BOOT 0x23380, AT 0x32810, SMS 0x38c10 and loopback 0x2a660 bytes: all builds
completed and fit the 1 MiB app partition. Generated configs retain separate
safety gates. Object inspection confirms the SMS test entry frame is 64 bytes
and the PDU encoder frame 1584 bytes; this is not full runtime stack proof.
SMS compilation used a synthetic destination; rebuild before manual sending.
No flashing, serial connection, physical SMS or receipt verification occurred.
Physical retest of the prior stack fix remains pending. Push outcome is reported
after publication rather than assumed here.

## 2026-12-01: physical SMS test crash diagnosis and stack fix

User-supplied runtime evidence shows the modem preflight passed (`AT`, SIM READY, home registration and CSQ 31), then the first SMS image panicked in `nvs_flash_init` before `AT+CMGF=0`, `AT+CMGS` or Ctrl+Z. The backtrace and frame layout identify main-task stack exhaustion: the ten-segment PDU array reserved several KiB in `board_sim800c_sms_test`, corrupting heap metadata before NVS allocated its partition table. Therefore this run submitted no SMS and provides no modem-acceptance or receipt evidence.

Moved the fixed multipart workspace to static storage and retained explicit wiping after encoding/submission. This preserves bounded memory, one-shot behavior and SAFE_BOOT. Verification and commit identity are reported after execution; the corrected image still requires a new physical run.

## 2026-12-01: first one-shot Persian SMS transmission image

Implemented an opt-in ESP32 + SIM800C test image without changing SAFE_BOOT or enabling production modem operation. Iranian mobile normalization is independent of SMS encoding and accepts the four approved local/international forms while rejecting malformed input. A fixed-memory encoder creates GSM PDU-mode SMS-SUBMIT frames with UCS-2 and concatenation UDH; the exact 73-unit Persian message produces two parts (67 + 6). The UART flow selects `AT+CMGF=0`, supplies the TPDU length excluding the SMSC length, waits for the prompt, sends Ctrl+Z once, and requires `+CMGS` plus final `OK` with bounded timeouts and sanitized errors.

Submission safety: NVS consumes the one-shot test before modem interaction and journals each segment attempt/acceptance. Nothing retries after Ctrl+Z; timeout/reset becomes unknown and later boots refuse an automatic resend. Modem acceptance is logged separately from physical delivery, which remains NOT RUN/NOT VERIFIED in this environment.

Verification: `npm test` passed 11/11, including all requested number forms/invalid inputs and the exact message segmentation. ESP-IDF 5.5.2 SMS image built at 0x38a00 bytes and SAFE_BOOT at 0x23380 bytes, both within the 1 MiB app partition. Generated configuration confirms SMS gates only in `build-sms`; SAFE_BOOT has none. No firmware was flashed and no SMS was physically sent by repository tooling. Exact manual build/flash and receipt-verification steps are in `firmware/esp32/README.md`.

## 2026-12-01: bounded SIM800C network-registration diagnostic

User-supplied monitor output confirms physical UART1 communication at 9600 8N1, successful `AT`/`ATI`, SIM READY, `+CSQ: 30,0`, and clean diagnostic completion. Extended the separate diagnostic with `AT+CREG?`. It reports not registered, home, searching, denied, unknown and roaming states; accepts home/roaming, stops immediately on denied or malformed data, and polls other valid states at most six times with five-second intervals. A non-READY SIM stops without automatic PIN entry. SAFE_BOOT and production behavior remain unchanged. Build verification is recorded after execution; no firmware was flashed by repository tooling.

## 2026-12-01: separate SIM800C UART1 AT diagnostic

Implemented an opt-in diagnostic build for the user-verified ESP32/SIM800C assembly. It uses UART1 GPIO25 TX/GPIO26 RX at 9600 8N1 and sends only `AT`, `ATI`, `AT+CPIN?`, and `AT+CSQ`. Each command is bounded to three attempts with a two-second response window. Timestamped logs include TX labels, sanitized RX classifications, CPIN state, parsed CSQ values, timeouts and errors; identification, unexpected lines and modem error details are redacted. The diagnostic stops and cleans up on failure. It never controls PWRKEY, submits a PIN, sends SMS, changes modem settings or starts background operation.

Added independent Kconfig gates and `sdkconfig.at.defaults`. Default SAFE_BOOT gates remain disabled and its behavior is preserved. ESP-IDF 5.5.2 SAFE_BOOT and AT diagnostic builds passed; physical UART/AT execution was not performed. Flashing instructions are in `firmware/esp32/README.md`.

## 2026-12-01: wiring, first AT-test readiness and flash review

Reviewed GPIO/UART code, Kconfig, defaults and safe generated configuration. UART1 TX25/RX26 remains intended; GPIO27 is future PWRKEY only. Extended the existing hardware authority with a bounded first-AT procedure and prerequisite power/translator/wiring verification. Recorded updated user-supplied safe boot as partial A3 evidence, not modem validation.

Installed IDF 5.5.2 source confirms the 2 MiB header limits usable size despite 4 MiB detection. Recommend a later deliberate 4 MiB configuration, retaining DIO/40 MHz and current partitions. No firmware, configuration, defaults or test gates changed. Documentation-only review: no build rerun, serial access, flash write or physical testing. First AT exchange remains pending verified wiring and a separately gated diagnostic implementation.


## 2026-12-01: safe firmware diagnostic logging

Reviewed all current ESP32 firmware: only safe startup and gated UART loopback exist. Added module-tagged application stages, chip/reset/flash metadata, free/minimum/largest heap, read-only GPIO configuration, explicit inactive modem/AT/SIM/registration/Wi-Fi/MQTT-TLS states, and detailed gated UART initialization/TX/RX/timeout/verification/cleanup diagnostics. Added the direct GPIO component dependency. Cleanup failures now prevent a false loopback PASS. No raw payloads or credentials are logged. Existing SAFE_BOOT marker and no-peripheral-initialization behavior remain; no hardware gate defaults changed.

Validation: ESP-IDF 5.5.2 safe and loopback builds both exited 0; app sizes 0x22fd0 and 0x2a300 respectively, both fit the existing 1 MiB app partition. Safe generated config has all hardware-test flags disabled; loopback flags are confined to its separate compile-check configuration. Both use INFO logging with RTOS timestamps. SDK Git ownership metadata warnings occurred during CMake configuration but did not prevent successful compilation; no global Git settings changed. npm test passed 8/8; SMS source/test hashes unchanged. No hardware flashed or tested. Previous user-provided safe boot is not verification of this new image. AT, SIM, Wi-Fi and MQTT event logging remains blocked on the respective unimplemented drivers and physical gates; inactive-state logs do not substitute for those implementations. See firmware/esp32/README.md for logging policy and HIL steps.


## 2026-12-01: hardware decision provenance correction

Investigated the preserved brief, Phase 0 review and ADR history. The brief named a generic Linux SBC and modem candidates; the assistant introduced Pi 4 + EG25-G and incorrectly labeled its recommendation selected. No user approval supported that wording. ADR-004 is corrected to an unapproved alternative and ADR-019 records the cause and controlling user instruction.

Approved: existing ESP32 + SIM800C, ESP-IDF, standalone home deployment, Wi-Fi internet and outbound MQTT over TLS. Synchronized requirements, reviews, comparisons, README, hardware and firmware references. C3/ESP8266/Linux/LTE comparisons remain historical research; no MCU/SBC/modem substitution without explicit user approval. Qualification failure blocks a gate rather than authorizing a replacement. Active roadmap remains Aâ€“F with physical Phase A pending.

Documentation only: no code, tests, pin assignments or credentials changed; no physical tests performed. Verification: npm test passed 8/8; SMS source and test SHA-256 hashes match the preserved baseline. No firmware rebuild was needed for documentation-only changes. Earlier dated recommendations below describe assistant research, not approved hardware decisions.


## 2026-12-01: wiring documentation clarification

Reviewed existing hardware specification, firmware GPIO/Kconfig, README and roadmap. Expanded hardware/prototype/esp32-sim800c.md in place as the single wiring authority; no duplicate hardware-wiring file created. Connection table now includes roles/GPIO proposals, signal direction, voltage domain, required components, mandatory/optional status, supplies/common ground, reset/PWRKEY and unused status/control signals. Added unsafe-connection guidance and exact board/PSU photo/marking checklist; updated README/firmware/roadmap section links.

No pin reassignment or source changes. GPIO25 TX / GPIO26 RX remain conditional classic-ESP32 proposals; GPIO27 is future transistor PWRKEY only. Exact headers, supply input, logic conversion and component values remain unresolved. SIM800C flow-control directions checked against the vendor pin table; no hardware tests performed. Existing prior test results are preserved, not reclassified as wiring verification. Documentation-only change; no firmware rebuild/test rerun needed.

## 2026-12-01: browser onboarding architecture (design only)

Added docs/device-onboarding.md covering all nine requested deliverables: provisioning architecture, customer journey, state machine, security model, local/cloud API and MQTT interactions, recovery/reset/transfer, LED states, implementation gates and hardware additions. Updated requirements, README, firmware roadmap, hardware notes and ADR-016â€“018; older architecture notices point to the current design.

Recommendation: temporary unique-password SoftAP, captive discovery only, trusted local HTTPS for Wi-Fi credential entry, separate factory identity and expiring one-time claim with fresh physical confirmation. A customer needs only a browser; no final domain or credentials are hardcoded. Per-device TLS certificate lifecycle and guided shelf-expired certificate repair are explicit feasibility/release gates, not claimed solved. Reset never silently releases ownership or erases uncertain submission evidence.

No source/firmware/infrastructure changes or hardware tests in this session. Existing Phase A and SMS work preserved. `npm test` rerun: 8 passed, 0 failed. No firmware rebuild was needed for documentation-only changes. Phase A physical gate remains open; planned onboarding milestones are D0 HTTPS/browser/PKI feasibility, D1 local setup, D2 outbound trust, E1 claims, E2 customer journey and F lifecycle hardening. Exact board/flash and LED/button pins remain blockers for physical implementation. Publication verification is reported after execution; earlier progress below is historical.

## Current session: Phase A ESP32 + SIM800C foundation

User selected the existing ESP32 board and SIM800C. Revision 4 / ADR-015 overrides earlier C3/8266/LTE prototype recommendations. Reviewed the existing requirements, architecture, qualification and decisions; preserved previous documentation and SMS source/tests.

Implemented an ESP-IDF 5.5.2 Phase A project with safe chip/flash/heap/reset diagnostics and a separately enabled finite UART loopback component. Default image configures no modem pins/networking. Added current firmware architecture/Aâ€“F plan and conditional hardware pin/power/wiring/HIL specification. AT driver/init/registration is explicitly queued for Phase B after physical Phase A acceptance; SMS/Wi-Fi/MQTT/cloud/OTA remain later phases.

Verification: IDF 5.5.2 safe and enabled-loopback images both built successfully with compiler cache disabled. Generated configs confirm the safe image disables hardware-test gates and the opt-in image enables all three. Existing `npm test` passed 8/8 and both source SHA-256 hashes match the preserved baseline. No physical boot, loopback, power or modem tests were executed. Previous cache-enabled attempts stalled and were interrupted; a PowerShell argument-parsing attempt was corrected by quoting -D arguments and explicitly invoking Python. No global SDK/Git configuration was changed. Exact board/carrier/supply details are pending; final header-level wiring and physical Phase A sign-off are blocked on those facts and test access. Do not mark Phase A complete or advance to B yet.

## Latest session: formal Hardware and Connectivity Qualification

Completed desk research and comparison matrix for ESP8266, classic ESP32 and ESP32-C3; documented SIM800/2G examples, LTE candidate qualification, mTLS memory/validation gates, reconnect tests, OTA/rollback, secure provisioning and claim, cost allowances and production concerns. Research document: hardware-connectivity-qualification.md (hardware authority is now ADR-015/019). Synchronized README, requirements precedence, both earlier architecture reviews, ADRs 011â€“014 and this report; previous documents and implementation preserved.

Historical assistant recommendations, never approved as hardware selection: ESP32-C3; SIM800C for an operator-qualified 2G lab only; regional A7672 LTE Cat-1 family for production qualification, exact variant pending target markets. Outbound Wi-Fi/MQTT mTLS, configurable domain, cloud queues and conservative unknown outcomes remain. No new firmware, infrastructure, dependencies or hardware purchases.

New user evidence: the user personally tested SIM800 successfully on their local network. Recorded as user-reported prototype evidence, not independently reproduced or a claim of SIM800C identity. The existing tested SIM800 can remain the local prototype modem while exact variant/operator, coverage of tests and service-lifetime evidence are collected. The unapproved production LTE research remains conditional and does not invalidate that local success.

Roadmap: HCQ-0 desk assessment complete; HCQ-1 market/SKU/RFQ pending, then bench TLS/power, reliability/claim, OTA/recovery and operator pilot gates. Estimated execution 4â€“6 engineer-weeks plus procurement/operator delays after authorization. Target countries/operators remain unknown; sample sunset notices are not an approved launch-market matrix. Hardware cost allowances are not supplier quotes.

GitHub destination verified as Parsa1212ah/MsgFlow; its initial main branch contained only a blank README. Publication preserves that existing history and includes the complete local foundation/documents. Actual publish and verification outcome is reported in the session response; this document does not assert an unobserved push.

Verification: `npm test` rerun â€” 8 passed, 0 failed. SHA-256 hashes of existing planner and test source match pre-edit values; no source/test edits in this session. Remote-content verification is reported after publication. No MCU, TLS, modem, OTA, power or operator tests have run. Earlier session notes below are historical.

## Latest session: home gateway architecture revision

Completed: reviewed prior decisions and primary manufacturer/protocol documentation; added [revision 2 assessment](home-gateway-architecture.md) and [requirement amendment](requirements-home-gateway.md). Updated README, original review/brief precedence notices and ADR register (007â€“010 plus amendments). All existing source/test files and earlier deliverables are preserved.

Decisions: ESP8266 + SIM800 is the requested qualification target; Wi-Fi carries outbound cloud traffic, SIM800 carries 2G SMS. Prefer MQTT/TLS with configurable DNS endpoint, bounded per-segment commands and cloud-owned offline queues. Keep modular monolith/outbox, tenant isolation and no-resend unknown semantics. Replace Linux/SQLite agent assumptions with embedded firmware/flash-journal design. Multiple customers/devices are now MVP scope.

Current phase: Phase 0 architecture revision delivered; further implementation deferred as requested. Next: exact hardware/operator inventory and TLS/power feasibility gates, followed by bounded contracts/journal simulation. Final domain/infrastructure can be supplied later without changing the architecture. No firmware, infrastructure or dependencies added.

Verification this session: reran `npm test` on the preserved implementation â€” 8 passed, 0 failed. No firmware build, typecheck, broker integration or hardware tests ran; this was a documentation-only revision.

Remaining issues: ESP8266 NRND and limited heap; SIM800 2G availability; exact board/flash/modem/firmware and power profile unknown; mTLS footprint, trusted-time bootstrap, flash atomicity and OTA/recovery require bench evidence. No hardware or integration verification claimed. The previous session report below is historical; its SQLite agent next step is superseded.

## Completed

- Inspected an empty Git repository with no commits, source, dependencies or repository AGENTS.md. Git status required a command-scoped safe.directory override because the sandbox identity differs from the owner; no global Git configuration was changed.
- Preserved the complete user brief in requirements.md.
- Researched manufacturer hardware documentation and official software requirements; wrote the 24-part engineering review and six architecture decisions.
- Began phase 2 with a dependency-free TypeScript SMS segment planner and eight unit tests. No production service was created.

## Files

README.md, .gitignore, package.json, docs/requirements.md, docs/engineering-review.md, docs/decisions/README.md, docs/progress.md, packages/sms-core/src/segments.ts, tests/segments.test.ts.

## Verification observed

- Runtime: Node 22.21.0, npm 10.9.4, Python 3.11.2.
- `npm test`: 8 passed, 0 failed. Includes 1,200 packing/reconstruction cases within one test.
- Docker is not on PATH. No PostgreSQL, Redis, MQTT, API or hardware integration tests ran.
- TypeScript compiler was not found on PATH. Typecheck, lint and build are not configured or claimed passed. Node type stripping only executes the TypeScript source.

## Decisions and limitations

Modular monolith, tenant-scoped PostgreSQL, transactional outbox, certificate-authenticated MQTT, durable agent submission evidence and no automatic retry of unknown outcomes. Hardware recommendation is conditional on operator and exact carrier qualification. v1 text supports GSM-7 and BMP UCS-2; non-BMP text is explicitly rejected. Exact software patches must be resolved and verified before adding third-party services.

## Current phase and next work

Phase 0 review delivered; phase 2 software foundation started. Phase 1 procurement/HIL remains pending.

1. Resolve and lock compiler/linter dependencies and add strict typecheck/build gates.
2. Implement runtime-validated MQTT contracts, command expiry and payload identity tests.
3. Implement durable SQLite agent journal, mock modem and crash/replay tests around submission boundary.
4. Add container services with mTLS/ACL integration tests, then backend tenant schema/outbox and authenticated API.
5. Qualify hardware in parallel once country, operator, available equipment and budget are known.

No purchases, deployment, credentials, physical modem tests or live SMS sends occurred. MVP acceptance remains outstanding.

## 2026-12-12: customer SMS outbox and MQTT worker foundation

Implemented a local production-code path from the customer API to the transactional outbox and MQTT worker. The API validates device IDs and bounded BMP text, normalizes Iranian recipients, enforces tenant membership and send roles, applies five-minute command expiry, and uses an idempotency key tied to the same device, recipient and body. A retry with that key and changed content returns a conflict. A harmless `device.ping` route and worker contract now queue, expire, publish and record a device PONG separately from SMS. The worker uses device-specific command topics, recent-presence gating, QoS 1, bounded leases, a durable `publishing` state, result-event validation/deduplication, and terminal unknown outcomes after an uncertain publish or worker crash. Expired presence is marked offline; a device hello after successful ownership claim updates its presence.

Updated the web panel to distinguish local preview from production API responses, label backend queue status accurately, preserve the idempotency key across an uncertain request in the browser session, prevent changed-content retries under the same key, and avoid silently falling back to local preview after the production API has been observed. Message history now shows backend, broker, modem and unknown statuses separately.

This is not a production-ready customer SMS path: migration 004 and the worker are local only; no server or database migration was run; the systemd worker is not installed/enabled; broker device ACLs and per-device MQTT credentials are not provisioned; and the firmware does not yet implement customer `sms.send` or durable SMS command IDs/results. Added an opt-in ESP32 `device.ping` receiver; its local ESP-IDF build passed at 168,848 bytes (84% free in the current 1 MiB app slot). `npm test` passed 46/46 and `node --check` passed. The image was not flashed, no MQTT command or SMS was sent, and no PostgreSQL migration or live broker test was run. The admin one-shot SMS test remains separate and unchanged.

## 2026-12-12: customer panel to ESP32 SMS command path

Aligned the ESP32 panel-test firmware with the local customer worker's version-1 `sms.send` and `sms.result` topics and payloads. The device derives its MAC-scoped MQTT identity, announces/refreshes `device.online` during the bounded test session, validates UUID/schema/expiry and bounded BMP text, normalizes Iranian numbers independently, and sends UCS-2 PDU data only after a valid device-topic command. Results include a stable event ID, modem status, and `receipt_verified=false`; logs omit the recipient and text.

Added a 32-entry, five-minute NVS command journal. It stores command/event IDs, expiry and result state, not recipient/message text. Any command ID replay returns the prior result without resubmitting; backend idempotency rejects changed-content reuse. The journal commits the irreversible boundary before Ctrl+Z, rechecks expiry there, reports uncertain post-boundary results without retry, and refuses commands if its active window is full. The worker now dispatches at most one SMS at a time per device, preventing concurrent modem commands. The panel flash helper blocks use of the shared diagnostic MQTT principal.

Verification: ESP-IDF 5.5.2 `build-paneltest` passed; image is 0xf8d10 bytes with 3% free in the current 1 MiB app slot. `npm test` passed 49/49, including online-event parsing, per-device dispatch serialization and tenant-scoped presence recording; Node syntax checks and the PowerShell helper parse passed. `tests/test_firmware.py` passed the diagnostic/UART/AT host scenarios. A separate default `build-safe` passed at 0x29410 bytes (84% free), confirming SAFE_BOOT still builds with hardware gates disabled. This is a local engineering profile only. No flash, live broker publish, server/database change, modem command, SMS, or handset test was performed. Migration 004, worker/service credentials, device ACL/principal, and server-side worker remain unapplied/uninstalled. Production readiness still requires deployment review, ACL/device credential verification, a staged `device.online` + `device.ping` path, real panel command test, physical modem/handset verification, failure/reconnect tests, and partition capacity review. `build-paneltest` is too close to the current app partition for OTA and must not be treated as a release image.

## 2026-12-13: admin SMS panel contract repair

Corrected the admin panel after reproducing why its send button stayed disabled: its durable state was permanently one-shot, and its service published the retired diagnostic `sms.test.send` version-2 topic/schema. The current ESP32 panel-test firmware instead accepts version-1 `sms.send` on its per-device command topic and emits `sms.result` and `device.online` events. The admin service now targets the known prototype UID `esp32-ec94cb6d7380`, subscribes to both device event topics, returns recent presence, and acknowledges only persisted matching result events. The panel retains the old one-shot result through a version-2 history migration, assigns fresh command IDs to distinct attempts, makes each HTTP request ID idempotent, preserves unknown outcomes, and requires an explicit warning acknowledgement before sending after an unknown result. MQTT ACL generation and the local environment template now use only the device-scoped command and event topics.

Verification: the full Node test suite passed 56/56, including device-compatible command schema, multi-attempt IDs, unknown-outcome confirmation, durable migration, device presence, result re-acknowledgement, active-timeout isolation, and UI Persian/English/button behavior. Commit `d0c6dd2` was deployed to the existing host after backing up the panel assets, service files and state under `/home/aschkan/Desktop/smsrelay-admin-backup-20261213-1210`. The existing state file migrated to schema version 2 without being cleared. The device-scoped ACL was applied; MQTT authentication and both event subscriptions passed. Live `/admin` assets return HTTP 200 and unauthenticated status still returns 401. No MQTT command publish, physical SMS, or handset test was performed. No firmware, DNS, reverse proxy, TLS listener or customer API was changed.

## 2026-12-13: device presence in customer and admin panels

The customer API already returns organization-scoped device status and the
MQTT worker records `device.online` events and expires stale presence after 90
seconds. The customer dashboard now renders every device returned for the
signed-in organization, shows last contact, and refreshes the status every 15
seconds. The admin diagnostic page shows the configured prototype UID and last
contact; its existing status polling now uses the same 90-second freshness
window. Both interfaces clarify that offline means no recent server event and
does not prove the device is powered off. Local preview and unavailable API
states are not presented as live device status.

This changes panel presentation only: no MQTT topics, firmware, heartbeat
interval, database schema, DNS, proxy, or service configuration was changed.
The existing Node suite passes 56/56; it does not directly exercise the new
customer presence rendering, and an interactive browser-layout check was not
performed. The updated assets were deployed on 2026-12-13 after a backup at
`/home/aschkan/Desktop/smsrelay-presence-backup-20261213`. The admin service is
active; local upstream checks returned 200 for the home page, customer app,
and admin page, and 401 for unauthenticated customer/admin status routes. The
customer and admin JavaScript files returned 200 over public HTTPS. No MQTT
command or SMS was sent. The admin page remains scoped to the one UID in
`SMSRELAY_TEST_DEVICE_UID`; it is not a fleet-wide administrator inventory.
See [device presence](device-presence.md).


## 2026-12-13: persistent ESP32 MQTT service recovery

The admin API showed the broker connected while ESP32 presence was stale. The
physical board was still running the bounded five-minute `paneltest` image; the
persistent device-service image had only been built because a monitor process
held COM5. Confirmed the ignored device-service configuration had distinct
per-device MQTT credentials, stopped the stale monitor, then rebuilt and
flashed `build-device-service` to the ESP32-WROOM-32 on COM5. esptool verified
the bootloader, application and partition-table hashes. The 0xf9af0-byte image
fits the current app partition with about 2% free.

The flash reset succeeded. The serial monitor then terminated on a Windows
CP1252 Unicode output error, so the initial boot log was not captured. The live
authenticated panel independently recorded `device.online` at 15:09:48Z,
15:10:48Z, 15:11:48Z and 15:15:49Z while the broker stayed connected, keeping
the device online for more than six minutes and beyond both the 90-second stale
threshold and previous five-minute session limit. This confirms the persistent
service is active and heartbeating. The wrapper now forces UTF-8 while IDF
monitor runs to prevent a Windows CP1252 output crash. No SMS or MQTT command
was sent. No Wi-Fi outage or long-duration soak test was forced; those remain
the next reliability checks. The profile remains an engineering prototype
without OTA rollback.

## 2026-12-13: fix SMS preflight in the persistent device service

The latest admin attempt at `2026-12-13T16:17:27Z` was again `not_submitted`
despite current device heartbeats. Source and generated-config inspection found
the deterministic cause: `board_sim800c_at_diagnostic()` excluded
`CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE` in both compile guards. The service image
therefore returned `ESP_ERR_INVALID_STATE` immediately, without opening UART1;
its caller recorded `AT_PREFLIGHT_FAILED`. The standalone AT diagnostic used
a different enabled profile and passed. The earlier transient-modem hypothesis
was not the cause of these service-image failures.

Added the service to both diagnostic guards. Expanded the existing host harness
to compile and execute nine profile/gate configurations. The new service-profile
case failed before the source fix; all nine passed afterward, including the
inert SAFE_BOOT/unverified-board cases. No modem retries, submission boundaries,
message journals, network settings or server services were changed.

ESP-IDF 5.5.2 build passed at `0xfa510` bytes, with `0x5af0` bytes (about 2%)
free in the current app partition. Flashed the corrected persistent image on
the physical ESP32 at COM5; all three flash-region hashes verified. Captured
serial output without resetting the device. A single fresh admin API request
at `2026-12-13T16:24:10Z` (command
`38b8aed6-d5e8-4ddb-958e-0a0636ff35d7`) passed AT preflight with SIM READY,
home registration and CSQ 25/0, then submitted one UCS-2 SMS. SIM800C returned
`+CMGS: 103` and final `OK`; the device published `MODEM_ACCEPTED`, received
the result acknowledgement and persisted it. The operator separately confirmed
complete receipt of this new test on the authorized handset. Earlier attempts
were not retried. The API's `receiptVerified=false` remains accurate for its
automated protocol; the human receipt confirmation is recorded here.

The device remains on the corrected persistent-service firmware. This is one
verified panel-to-handset send, not a long-duration soak or new multipart test.
No server deployment was needed for this firmware-only correction.

## 2026-12-13: durable admin queue while the device is offline

The user powered the device off before sending from the admin panel. The old
route published once without checking a live device response, started its
two-minute result timer immediately, and later reported an unknown outcome.
It had no safe queue of never-dispatched requests to resume on device return.

Added a durable `waiting_device` state, a 24-hour waiting deadline, authenticated
cancellation before dispatch, and a scheduler that probes device readiness.
A fresh correlated PONG is required even if a recent heartbeat still appears
online. The publication boundary is persisted before any SMS publish; crashes
or lost responses beyond it stay unknown and are never requeued. Waiting
requests survive service/broker restarts and remain bound to the same configured
device and recipient. Legacy queued/dispatched/unknown history is preserved.
The existing firmware implements the readiness probe; no firmware or broker
configuration changes were needed. Persian/English UI now distinguishes waiting,
dispatch, cancellation and expiry, with the original single confirmation box.

Validation: full Node suite passed 62/62. New cases cover a stale online
heartbeat, duplicate HTTP IDs/PONGs, wrong-device and expired PONGs, restart
before and after publication, broker outage/recovery, cancellation, target
change, expiry and bilingual queue controls. Deployed only the admin server
and admin JavaScript to the existing service, with a backup at
`/home/aschkan/Desktop/smsrelay-offline-backup-20261213-164215`. The service
and broker reconnected, public assets contain the new controls, and
unauthenticated status still returns 401. The user's previous unknown attempt
remained unknown and was not resent. No new SMS was generated during this
deployment. At deployment, physical offline/reconnect validation was pending:
no USB serial port was available, and a manual power interruption was requested.

Operator follow-up: the user subsequently reported that the physical
power-off/reconnect queue test passed and the message arrived on the handset.
Record the queue test and handset receipt as user-confirmed; the agent did not
capture a new serial trace or independently repeat this test. The user explicitly
clarified that the delivery confirmation referred to receiving the SMS on the
phone, not an automatic delivered status in the panel. Automatic carrier
delivery-report processing remains unimplemented and is not marked tested.

## 2026-12-14: overnight send failure and durable modem diagnostics

The operator reported an online device that did not send after an overnight
run. Authenticated history shows the request created at 07:33:09.074Z ended at
07:34:10.598Z as `OUTCOME_UNKNOWN / MODEM_OUTCOME_UNKNOWN`. The device returned
this result; this was not a request stranded in the offline queue. The elapsed
61.524 seconds is consistent with the existing 60-second modem-result timeout,
but the legacy error code does not distinguish timeout, malformed replies,
cleanup failure, or interrupted processing. The original serial trace was not
available. Connecting USB restarted the ESP32; subsequent passive capture
showed a fresh boot. Current connectivity cannot establish the earlier cause.
No power, mobile-network, UART, or modem root cause is marked confirmed or fixed.

Added bounded, non-sensitive failure codes to the existing result and NVS
journal, without changing its layout or version. These distinguish a missing
submission acknowledgement, missing final OK, malformed/oversized response,
UART failure, partial multipart submission, cleanup failure, and interrupted
processing recovered from the journal. The admin API exposes the stored code;
Persian/English panel explanations use an allowlist and never display raw modem
text. Existing unknown outcomes remain unchanged; they cannot be reconstructed
retroactively. See the [firmware diagnostic reference](../firmware/esp32/README.md#durable-modem-failure-diagnostics--2026-12-14).
The approved hardware, SAFE_BOOT gates, 60-second timeout, submission boundary,
no-retry rule, credentials and partition layout are unchanged.

Validation: the full Node suite passed 64/64; the host firmware harness passed
all nine profile/gate configurations. ESP-IDF 5.5.2 built the persistent service
at `0xfa760` bytes (1,025,888), leaving `0x58a0` bytes in the 1 MiB app partition.
Flashed COM5 with all written-region hashes verified, preserving NVS. Passive
serial capture subsequently showed result recovery complete and recurring MQTT
heartbeats; the capture was closed without resetting the running board.
No fresh SMS was submitted by the agent, and no uncertain SMS was retried.
The intermittent overnight failure has not been reproduced or resolved.

Maintenance incident: a new operator request was created at 08:26:00.410Z while
installation was being prepared. The server deployment guard correctly refused
to proceed because that request was active. The agent nevertheless continued
with the separate firmware flash before inspecting that guard failure. This
coordination error may have interrupted that submission and was disclosed to
the user. At 08:26:48.838Z the device recovered its unfinished submission as
`OUTCOME_UNKNOWN / MODEM_SEND_INTERRUPTED`; it was not resent. This incident is
separate from the morning failure. A successful idle-status snapshot is not a
maintenance lock: future flashing must prevent new submissions for the whole
maintenance window, and any active-request guard failure must stop subsequent
mutations, including firmware flashing.

After the active request ended, deployed only the admin service and JavaScript,
preserving history and backing up to
`/home/aschkan/Desktop/smsrelay-modem-diagnostics-backup-20261214-082757`.
Verified the service restart, unauthenticated status rejection (401), live
diagnostic asset, authenticated error-code history, and a fresh device heartbeat.
No DNS, TLS/proxy, broker, or customer-service configuration changed. Additional
long-duration observation is needed; a working heartbeat is not a modem-health
or handset-delivery guarantee.

## 2026-12-15: separate factory-device testing from customer devices

The physical prototype `esp32-ec94cb6d7380` is already claimed by the owner's
organization in the production customer database, has one active device MQTT
credential, and reports online. The customer API lists devices by the signed-in
organization, so no additional claim or database mutation is needed for the
customer panel.

The admin panel had a single fixed UID, and its MQTT ACL still granted command
access to this customer-owned prototype. Existing uncommitted changes added a
multi-device selector; they were completed rather than replaced. The admin
server now treats `SMSRELAY_TEST_DEVICE_UIDS` as the authoritative exact
factory-test allowlist, including an explicit empty list. Each queued attempt
stores its chosen UID; freshness, ping/PONG correlation, command publication,
result validation and result acknowledgement are scoped to that UID. UI shows
each allowed device's connection state and clearly disables testing when the
list is empty. The admin ACL/probe helper supports exact per-device topics and
never adds topic wildcards. The installer starts with no factory-test UIDs.

The current customer's device is excluded from that factory-test list and ACL.
The admin page now has an add/remove form for factory-device UIDs. It calls a
CSRF-protected endpoint and a root-owned, socket-activated helper; the helper
checks the per-device MQTT principal and exact device ACL, rejects customer-
claimed devices through a read-only database check, updates only the admin
ACL/list, then signals Mosquitto to reload. The admin MQTT client reconnects
with the new exact topics. Changes are blocked while an SMS test is active.
The form does not create device credentials, flash firmware, claim ownership,
or send a device command/SMS. Remove the UID again before customer handoff.

The root helper units and UI were deployed on 2026-12-16 using the existing
trusted SSH identity and host key in the Srv project. The prior files and unit
were backed up under `/root/smsrelay-admin-7c2467f-bzv7jx13`. The public admin
page and new assets returned HTTP 200, authenticated status was available, the
MQTT session was connected, and unauthenticated status returned 401. The
factory list remains empty; no second board was registered. No SMS, MQTT
command, customer ownership change, firmware flash or modem action was performed.

## 2026-12-16: explicit admin device selection

The admin selector now starts with no device selected. Its status card remains
hidden until a device is selected, and changing the selection clears send
confirmation. An administrator may explicitly enable testing for a registered
customer device with the owner's permission. The helper binds this permission
to the current organization and checks it again before SMS dispatch. Device
ownership remains unchanged.

All 69 software tests passed. The updated panel and helper were deployed with a
backup under `/root/smsrelay-admin-a641ce2-o0oborxm`. The local health check
confirmed the new assets and broker connection. An attempt to enable the
existing customer's device for admin testing encountered a TLS connection
failure. Subsequent SSH connections timed out, so the registration outcome
remains unverified. No SMS was requested or sent.
