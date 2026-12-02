# Progress report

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
