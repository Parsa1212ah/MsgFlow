# MsgFlow

MsgFlow is the firmware and platform repository for **SMSRelay**. The official
customer website is [smsrelay.ir](https://smsrelay.ir); ESP32 devices use
`mqtt.smsrelay.ir` for outbound MQTT over WSS/TLS.
[Hardware testing checklist](docs/hardware-testing.md).

Distributed, customer-owned home SMS gateways connected to the MsgFlow cloud. **The first prototype uses the user's existing ESP32 development board + SIM800C with ESP-IDF.** No ESP32-C3/ESP8266 switch is planned for this prototype. Exact ESP32 board and modem carrier remain to be identified.

**Approved hardware (2026-12-01): existing ESP32 + SIM800C, ESP-IDF, home Wi-Fi uplink and outbound MQTT over TLS. No different MCU, Linux SBC or modem may be adopted without explicit user approval.** See [ADR-019: decision provenance and approval boundary](docs/decisions/README.md#adr-019-hardware-approval-and-provenance--accepted).

## Current state

**Local phone onboarding (not deployed):** The customer panel now offers mobile number OTP login and mandatory first-use profile completion in the local development backend. OTP requests go through an authenticated loopback bridge to the device selected for site SMS in the admin panel; the bridge publishes only when that device has a recent heartbeat and the broker is connected. The local backend refuses dashboard API access until the profile and national card image are saved. See [local onboarding setup and limits](docs/local-phone-onboarding.md). The PostgreSQL customer API has not yet been migrated to phone accounts, so this is not a production login path.

The 2026-12-11 enrollment attempt is recorded in [the validation record](docs/device-enrollment-validation.md). A later physical Wi-Fi/MQTT test and the customer SMS path superseded that connectivity result.

Phase A software preparation includes SAFE_BOOT, an opt-in UART jumper test, and a separate bounded SIM800C AT diagnostic. User-supplied output confirms UART, SIM readiness, home registration and signal queries. Phase C includes the separately gated Persian multipart PDU test; a prior handset receipt was user-confirmed. Phase D includes the WSS/TLS diagnostic, which previously received a QoS 1 broker PUBACK on the physical ESP32.

**Current SMS command status (2026-12-13):** the customer API, PostgreSQL migrations through 005, MQTT worker, device-scoped ACL/principal and opt-in ESP32 panel-test image are active on the authorized server and attached prototype. One authenticated HTTPS request reached the worker and physical device; the user confirmed receipt of the complete Persian multipart SMS. The device reported `OUTCOME_UNKNOWN` rather than a verified `+CMGS`/`OK` result, so the database retains `unknown` and no automatic resend occurs. A possible long PDU echo issue has been guarded with `ATE0` and the rebuilt image was flashed, but that correction has not yet been verified by another SMS. The image is a bounded engineering profile with only 3% free in the current 1 MiB app slot; it is **not** a production release. See the [customer integration README](infrastructure/smsrelay-customer/README.md), [firmware instructions](firmware/esp32/README.md) and [current progress](docs/progress.md).

The panel's harmless connection check was tested end to end: the live API
returned `status=pong` and `device_received=true` for a command answered by
the physical ESP32. No SMS was submitted for this check.

- [Current firmware architecture and Aâ€“F roadmap](docs/firmware-architecture.md)
- [First-time setup and secure ownership design](docs/device-onboarding.md): browser flow, state machine, local HTTPS/PKI gate, API/MQTT contracts, reset/transfer and LED/button behavior. Architecture only; not implemented.
- [Authoritative wiring table](hardware/prototype/esp32-sim800c.md#conditional-pin-assignments), [power requirements](hardware/prototype/esp32-sim800c.md#power-and-protection), and [first AT diagnostic procedure](hardware/prototype/esp32-sim800c.md#first-at-diagnostic--implemented-execution-pending). The user reports the assembly verified; repository maintainers have not independently measured it.
- [ESP-IDF build instructions](firmware/esp32/README.md)
- Official device MQTT hostname: `mqtt.smsrelay.ir`. The diagnostic and opt-in panel profiles use WSS through the existing HTTPS listener on port 443. The server and ESP32 diagnostic history is in [MQTT staging validation](docs/mqtt-staging-validation.md). Per-device production credentials and ACL lifecycle remain onboarding prerequisites.

- [Prior hardware/connectivity qualification](docs/hardware-connectivity-qualification.md): risk/test research retained; revision 4 overrides MCU choice and phase order.
- [Home gateway architecture](docs/home-gateway-architecture.md): fleet baseline; revision 4 governs ESP32 + SIM800C and revision 5 governs onboarding.
- [Current requirement amendment](docs/requirements-home-gateway.md): overrides conflicting original hardware/deployment requirements.
- [Original engineering review](docs/engineering-review.md): retained baseline; superseded sections are explicitly identified.
- [Original project requirements](docs/requirements.md)
- [Architecture decisions](docs/decisions/README.md)
- [Progress and next steps](docs/progress.md)
- [Customer backend and PostgreSQL deployment](infrastructure/smsrelay-customer/README.md): production API, schema migrations, tenant RLS and remaining worker/security milestones.
- [Prototype device hello and MQTT validation](docs/device-enrollment-validation.md): historical time-limited HTTPS hello and staging MQTT health publish; it is not production identity or an ownership claim.

## Run the foundation tests

Requires Node.js 22.21 or newer; production target is a patched Node 24 LTS.

```sh
npm test
```

No installation or external services are needed. The test command uses Node's experimental TypeScript stripping on Node 22; it does **not** typecheck. Full compiler/linter/build and container integration gates must be added before service implementation is considered validated.

`packages/sms-core/src/segments.ts` plans GSM-7 or strict UCS-2 text with at most ten parts. It counts GSM extension characters as two septets and packs each part without splitting an escape sequence. BMP Persian and mixed-language messages are supported. Non-BMP characters (including many emoji) are rejected explicitly until a tested modem-compatible policy exists. This is a segment planner, not a PDU encoder.
