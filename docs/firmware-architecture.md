# Firmware architecture and phase gates — revision 4

**Approved hardware (2026-12-01): existing ESP32 + SIM800C, ESP-IDF, home Wi-Fi uplink and outbound MQTT over TLS. No different MCU, Linux SBC or modem may be adopted without explicit user approval.** [Approval record](decisions/README.md#adr-019-hardware-approval-and-provenance--accepted).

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

Phase D now has separate opt-in Wi-Fi and MQTT preparation images. The Wi-Fi image provides the ESP-IDF STA lifecycle, bounded reconnect attempts, DHCP/IP logging and configurable DNS/HTTPS probing with certificate-bundle verification. The MQTT image requires an `mqtts://` URI, performs bounded SNTP trusted-time synchronization, uses the ESP-IDF certificate bundle, connects with MQTT 3.1.1, publishes one QoS 1 diagnostic payload and waits for `PUBLISH_ACK` before stopping. Credentials are local ignored Kconfig values; Wi-Fi/MQTT sources are excluded from SAFE_BOOT and SMS images, and those images do not execute networking behavior. The official configurable server hostname is `MsgFlow.relaynode.ir`; user-reported DNS, HTTPS 200 and wildcard-certificate checks make it ready for the hardware internet diagnostic. Broker port/protocol, device credentials, ACLs/topics and trusted time remain prerequisites for a physical MQTT run. Durable production sessions, fleet identity and command queues are deliberately not implemented in the diagnostic.

First-boot prototype preparation adds an independently gated WPA2 SoftAP and local HTTP form. Missing credentials enter AP setup; valid submitted credentials are committed to the `msgflow_wifi` NVS namespace, followed by restart and STA testing. This is intentionally a lab bridge, not completion of the production onboarding architecture: local HTTPS/trust, encrypted storage, physical setup authorization, timeout/recovery, captive discovery, ownership and reset controls remain open gates.

Phase D local provisioning and Phase E ownership follow [revision 5](device-onboarding.md): unique-password temporary SoftAP, discovery-only captive HTTP, authenticated HTTPS credential entry, encrypted candidate/active storage and physical setup sessions. Resolve per-device certificate renewal/offline repair and browser usability before implementation rollout. Wi-Fi setup never assigns ownership. Phase E separates factory identity, one-time claim + fresh physical confirmation, atomic tenant binding and operational ACL/credential activation. No permanent secrets in QR/source/logs; cloud login occurs only on cloud HTTPS. Local factory reset clears configuration but preserves identity, ownership and unresolved execution evidence. Hardware-dependent key protection/eFuse policy remains a separate qualification step.

Phase F: watchdog/recovery limits, reconnect/power-cut fault injection, capacity/flash wear, staged signed OTA, dual slots/rollback compatibility and protected journal; exact flash layout waits for measured board capacity and image size. No OTA, eFuse provisioning, broker, public deployment or automated SMS sending now.

## Revised roadmap / acceptance

| Phase | Deliverable | Gate |
| --- | --- | --- |
| A (current) | Buildable diagnostics, verified board/wiring/power, UART loopback | Both build configurations pass and A1–A6 physical evidence recorded |
| B | Modular SIM800C AT engine, initialization, registration | Parser unit tests, timeout/URC tests, real SIM readiness + registration |
| C (preparation) | One-shot outgoing Persian multipart diagnostic; later production send/receive | Codec/normalization tests and both images build; real receipt/reassembly still requires authorized HIL evidence |
| D | Wi-Fi and MQTT/TLS | Credential/hostname negative tests, reconnect tests, measured heap |
| E | Device registration and cloud execution | Ownership/ACL isolation, durable command/result dedup end to end |
| F | Recovery, OTA and integration hardening | Power-cut/soak/rollback evidence; production gates still apply |

Onboarding subdivisions (planned, not started): D0 browser HTTPS/captive/expired-certificate feasibility; D1 local Wi-Fi/LED/button/storage; D2 outbound identity/trust; E1 claims/ACL/activation; E2 novice customer journey/tenant isolation; F reset/transfer/rotation. D0 is a release-blocking feasibility gate, not permission to bypass Phase A physical validation.

Do not advance from A to B on a compiler success alone. The immediate AT-driver tasks are queued for B under the user's incremental strategy, not silently omitted.

Phase A wiring gate: resolve all items in the authoritative [inspection checklist](../hardware/prototype/esp32-sim800c.md#inspection-evidence-required), approve exact header mapping and translator/protection BOM, then execute A1–A6. Keep the [connection table](../hardware/prototype/esp32-sim800c.md#conditional-pin-assignments) in that original file; do not create competing pin maps in firmware or roadmap documents.

## Automated and physical verification

Retain `npm test` for the 8 existing cloud planner tests. Build default and explicitly enabled loopback images independently with IDF 5.5.2; inspect generated configs for correct gates. Build is not a hardware test. On-board finite loopback is a deterministic HIL test, including missing-jumper negative path. Later parser tests use synthetic fragmented input and no modem; hardware tests validate electrical/radio behavior separately. Record toolchain version and firmware hash with physical results, never secrets. Hardware evidence lives alongside the procedure, marked NOT RUN until observed.
