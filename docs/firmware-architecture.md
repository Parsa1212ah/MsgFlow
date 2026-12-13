# Firmware architecture and phase gates — revision 5

## Current prototype state — 2026-12-13

The approved ESP32 + SIM800C prototype now connects to the live customer
broker over verified WSS/TLS with a distinct device principal and exact topic
ACLs. A physical customer HTTPS command reached the ESP32 and its two-part
Persian PDU submission returned `+CMGS` and final `OK` for both parts. The
backend recorded modem acceptance, not handset delivery. The receiving old
keypad phone displayed incomplete text; complete reassembly remains
unverified. The production PDU encoder passed independent host decoding for
that 82-character vector and boundary lengths. SAFE_BOOT remains the default;
the active command profile is a five-minute opt-in prototype.

Application-level result acknowledgement and replay are implemented and
physically exercised; see [device result reconciliation](device-result-reconciliation.md).
The cloud commits a result before acknowledging it. Firmware stores that ack
in NVS, replays the same event after an outage, and never resubmits an SMS whose
modem outcome is uncertain. A controlled ESP32 reboot retained the acked state.
The active image remains a five-minute prototype with 2% free in its 1 MiB app
slot. Continuous operation, secure retail claiming, encrypted provisioning,
inbound SMS and OTA remain release gates. Historical implementation notes below
describe their stage at the time and are superseded where this current-status
section differs.

**Approved hardware (2026-12-01): existing ESP32 + SIM800C, ESP-IDF, home Wi-Fi uplink and outbound MQTT over TLS. No different MCU, Linux SBC or modem may be adopted without explicit user approval.** [Approval record](decisions/README.md#adr-019-hardware-approval-and-provenance--accepted).

## Implementation status — 2026-12-12

This status supersedes earlier statements below that Phase B and Phase C had not started. A common bounded UART1 AT transaction engine now handles the opt-in modem diagnostic and one-shot Persian PDU transmission path. Host mocks exercise parser boundaries and modem outcomes. The SMS path journals before Ctrl+Z and will not automatically retry an uncertain submission. SAFE_BOOT remains the default and does not initialize modem/network hardware. The current implementation is still a prototype: production identity/ACLs, tenant-scoped command processing, inbound SMS reconciliation, secure Wi-Fi provisioning, OTA, and production reconnect supervision are incomplete. See the [firmware production readiness report](firmware-production-readiness.md) for verified builds and blockers.

Revision 5 (2026-12-01) adds the [browser onboarding/security architecture](device-onboarding.md). Hardware choice and A–F gates remain unchanged. A prototype first-boot SoftAP form now exists for lab diagnostics, but the secure production provisioning requirements in revision 5 remain design-stage gates.

Phase 2 preparation (2026-12-02) adds separate opt-in Wi-Fi STA/DHCP/DNS/HTTPS and prototype first-boot SoftAP diagnostics. The official configurable server hostname is `MsgFlow.relaynode.ir`; [server integration requirements](server-integration.md) distinguish the working HTTPS target from the unverified future MQTT broker. A separate opt-in MQTT/TLS diagnostic now exercises one bounded QoS 1 publish and broker acknowledgement; production MQTT session management and device onboarding remain unimplemented.

2026-11-30. User-selected primary platform: **existing ESP32 + SIM800C**, ESP-IDF. ESP32-C3 is not selected; ESP8266 is a possible later comparison only. This revision supersedes prior MCU/modem recommendations and the HCQ implementation sequence. Keep HCQ risks/test criteria as qualification inputs.

## Implemented Phase A boundary

`firmware/esp32`: ESP-IDF project, safe diagnostic main, isolated board-support component, optional finite UART loopback, bounded SIM800C/SMS diagnostics and separately gated Wi-Fi diagnostics. Default configuration drives no modem pins and initializes no networking. Exact ESP32 board remains unknown; classic `esp32` is a compile profile only. See [wiring and HIL](../hardware/prototype/esp32-sim800c.md). Physical Wi-Fi/DNS/HTTPS execution remains pending.

## Planned module boundaries (not implemented yet)

```mermaid
flowchart TD
  App[Application supervisor] --> Commands[Validated command executor / journal]
  Commands --> Modem[SIM800C semantic driver]
  Modem --> AT[AT transaction engine / URC parser]
  AT --> UART[ESP-IDF UART transport]
  UART --> Board[Board pins / power controls]
  App --> Cloud[MQTT protocol adapter]
  Cloud --> Network[Wi-Fi / TLS lifecycle]
  Cloud --> Commands
  Network --> Identity[Provisioned identity / trust / config]
```

Hardware code does not import MQTT. SIM800C driver returns typed readiness/registration/failure events, never publishes cloud messages. Executor decides retries and journals irreversible submission; transport does not retry SMS. Fixed memory limits, finite waits and explicit overflow/error states are requirements, not implemented capabilities of the Phase A diagnostic.

Phase B AT driver design: separate serial transport, byte/line parser, command scheduler and semantic modem state machine. One outstanding AT command; recognize echo, OK/ERROR/+CME ERROR/+CMS ERROR and URCs independently, including interleaved/fragmented input. Bounded line/frame sizes with error recovery. Initialization sequence will synchronize AT, disable echo, configure error reporting, read modem identity, check CPIN, registration and signal. Never blindly submit SIM PIN or force reset repeatedly. Registration distinguishes home/roaming/searching/denied/unknown with a deadline; roaming is a policy choice. Actual SIM800C AT manual/firmware must be checked before implementing commands. No driver or network-registration success is claimed in Phase A.

Preparation update: a separate opt-in UART1 diagnostic performs a finite `AT`, `ATI`, `AT+CPIN?`, `AT+CREG?`, and `AT+CSQ` sequence at 9600 8N1 with sanitized logs and bounded retries. User-supplied output confirms the original four-command UART/SIM/signal sequence passed. The added registration query accepts home/roaming, polls transient states for a bounded period, and stops on denial or malformed data. It does not provide the production transport/parser/state machine above, persist configuration, control PWRKEY, send SMS, or run in SAFE_BOOT. Registration execution remains pending.

Phase C preparation now includes an independent Iranian mobile-number normalizer, a fixed-memory UCS-2 SMS-SUBMIT PDU encoder, and an opt-in one-shot transmission image. The authorized Persian test vector is 73 units and produces two concatenated parts (67 + 6). The image journals consumption/segment attempts before `AT+CMGS`, treats Ctrl+Z as the irreversible boundary, parses `+CMGS` plus final `OK`, and never automatically retries an uncertain segment. This is a bounded diagnostic, not the full production AT engine, receive assembler or durable command executor. Physical receipt and multipart reassembly remain unverified until the user observes the destination handset.

Phase D now has separate opt-in Wi-Fi and MQTT preparation images. The Wi-Fi image provides the ESP-IDF STA lifecycle, bounded reconnect attempts, DHCP/IP logging and configurable DNS/HTTPS probing with certificate-bundle verification. The MQTT diagnostic uses MQTT 3.1.1 over WSS at configurable `mqtt.smsrelay.ir:443/mqtt`, performs bounded SNTP trusted-time synchronization, validates the HTTPS certificate through ESP-IDF's CA bundle, publishes one QoS 1 diagnostic payload and waits for `PUBLISH_ACK` before stopping. The existing HTTPS reverse proxy routes the dedicated MQTT hostname to a loopback-only Mosquitto WebSocket listener; no separate public MQTT port or customer router port-forward is required. Credentials are local ignored Kconfig values; Wi-Fi/MQTT sources are excluded from SAFE_BOOT and SMS images, and those images do not execute networking behavior. Durable production sessions, fleet identity and command queues are deliberately not implemented in the diagnostic.

First-boot prototype preparation adds an independently gated WPA2 SoftAP and local HTTP form. Missing credentials enter AP setup; valid submitted credentials are committed to the `msgflow_wifi` NVS namespace, followed by restart and STA testing. This is intentionally a lab bridge, not completion of the production onboarding architecture: local HTTPS/trust, encrypted storage, physical setup authorization, timeout/recovery, captive discovery, ownership and reset controls remain open gates.

Phase D local provisioning and Phase E ownership follow [revision 5](device-onboarding.md): unique-password temporary SoftAP, discovery-only captive HTTP, authenticated HTTPS credential entry, encrypted candidate/active storage and physical setup sessions. Resolve per-device certificate renewal/offline repair and browser usability before implementation rollout. Wi-Fi setup never assigns ownership. Phase E separates factory identity, one-time claim + fresh physical confirmation, atomic tenant binding and operational ACL/credential activation. No permanent secrets in QR/source/logs; cloud login occurs only on cloud HTTPS. Local factory reset clears configuration but preserves identity, ownership and unresolved execution evidence. Hardware-dependent key protection/eFuse policy remains a separate qualification step.

Phase F: watchdog/recovery limits, reconnect/power-cut fault injection, capacity/flash wear, staged signed OTA, dual slots/rollback compatibility and protected journal; exact flash layout waits for measured board capacity and image size. No OTA, eFuse provisioning, broker, public deployment or automated SMS sending now.

## Revised roadmap / acceptance

| Phase | Deliverable | Gate |
| --- | --- | --- |
| A (physical gate pending) | SAFE_BOOT and finite diagnostics, verified board/wiring/power, UART loopback | Build passes and A1–A6 physical evidence recorded |
| B (prototype engine implemented) | Shared bounded AT transactions and finite SIM/registration diagnostic; production state machine/idle URC receive remains open | Host parser tests and real SIM readiness + registration on the current engine build |
| C (prototype transmission implemented) | One-shot outgoing Persian multipart PDU; production send/receive and durable cloud reconciliation remain open | Codec/normalization and fault tests; current-engine handset receipt/reassembly still requires HIL |
| D | Wi-Fi and MQTT/TLS | Credential/hostname negative tests, reconnect tests, measured heap |
| E | Device registration and cloud execution | Ownership/ACL isolation, durable command/result dedup end to end |
| F | Recovery, OTA and integration hardening | Power-cut/soak/rollback evidence; production gates still apply |

Onboarding subdivisions (planned, not started): D0 browser HTTPS/captive/expired-certificate feasibility; D1 local Wi-Fi/LED/button/storage; D2 outbound identity/trust; E1 claims/ACL/activation; E2 novice customer journey/tenant isolation; F reset/transfer/rotation. D0 is a release-blocking feasibility gate, not permission to bypass Phase A physical validation.

Do not treat compiler success as physical Phase A acceptance or production Phase B/C acceptance. The current shared transaction engine is test-profile code; production dispatch remains disabled pending backend identity, credential, ACL and command-contract work.

Phase A wiring gate: resolve all items in the authoritative [inspection checklist](../hardware/prototype/esp32-sim800c.md#inspection-evidence-required), approve exact header mapping and translator/protection BOM, then execute A1–A6. Keep the [connection table](../hardware/prototype/esp32-sim800c.md#conditional-pin-assignments) in that original file; do not create competing pin maps in firmware or roadmap documents.

## Automated and physical verification

Retain `npm test` for the 8 existing cloud planner tests. Build default and explicitly enabled loopback images independently with IDF 5.5.2; inspect generated configs for correct gates. Build is not a hardware test. On-board finite loopback is a deterministic HIL test, including missing-jumper negative path. Later parser tests use synthetic fragmented input and no modem; hardware tests validate electrical/radio behavior separately. Record toolchain version and firmware hash with physical results, never secrets. Hardware evidence lives alongside the procedure, marked NOT RUN until observed.
