# MsgFlow

Firmware repository for **ESP-SIM**, the RelayNode Communication project.
Parent domain: `relaynode.ir`; dedicated project subdomain: `MsgFlow.relaynode.ir`.
[Hardware testing checklist](docs/hardware-testing.md).

Distributed, customer-owned home SMS gateways connected to the MsgFlow cloud. **The first prototype uses the user's existing ESP32 development board + SIM800C with ESP-IDF.** No ESP32-C3/ESP8266 switch is planned for this prototype. Exact ESP32 board and modem carrier remain to be identified.

**Approved hardware (2026-12-01): existing ESP32 + SIM800C, ESP-IDF, home Wi-Fi uplink and outbound MQTT over TLS. No different MCU, Linux SBC or modem may be adopted without explicit user approval.** See [ADR-019: decision provenance and approval boundary](docs/decisions/README.md#adr-019-hardware-approval-and-provenance--accepted).

## Current state

On 2026-12-11 the enrollment image was built and flashed, but the board reported Wi-Fi disconnect reason 201 (configured AP not found), so HTTPS hello and MQTT were not reached. The temporary bearer was revoked and SAFE_BOOT was restored. See [the validation record](docs/device-enrollment-validation.md).

Phase A software preparation includes SAFE_BOOT, an opt-in UART jumper test, and a separate bounded SIM800C AT diagnostic. User-supplied output confirms UART, SIM readiness, home registration and signal queries. Phase C preparation adds an independently gated, one-shot Persian multipart PDU transmission image with an NVS no-resend journal; it is not automatic production modem operation, and no physical send is claimed from repository verification. Phase D includes a separate one-shot MQTT/WSS diagnostic; on 2026-12-08 the physical ESP32 verified TLS to `mqtt.smsrelay.ir`, connected over MQTT 3.1.1/WSS and received PUBACK for a QoS 1 test publish. SAFE_BOOT was restored afterward. The production customer API and PostgreSQL tenant foundation are now deployed; MQTT outbox dispatch, device credential issuance, delivery receipts and reconnect orchestration remain unimplemented. The production AT engine, inbound SMS and secure provisioning remain unimplemented. The TypeScript SMS planner/tests are preserved and now include Iranian-number normalization.

- [Current firmware architecture and Aâ€“F roadmap](docs/firmware-architecture.md)
- [First-time setup and secure ownership design](docs/device-onboarding.md): browser flow, state machine, local HTTPS/PKI gate, API/MQTT contracts, reset/transfer and LED/button behavior. Architecture only; not implemented.
- [Authoritative wiring table](hardware/prototype/esp32-sim800c.md#conditional-pin-assignments), [power requirements](hardware/prototype/esp32-sim800c.md#power-and-protection), and [first AT diagnostic procedure](hardware/prototype/esp32-sim800c.md#first-at-diagnostic--implemented-execution-pending). The user reports the assembly verified; repository maintainers have not independently measured it.
- [ESP-IDF build instructions](firmware/esp32/README.md)
- Official device MQTT hostname: `mqtt.smsrelay.ir`. The opt-in MQTT diagnostic uses WSS through the existing HTTPS listener on port 443 and a dedicated reverse-proxy route to a loopback-only broker listener; no router port-forward or separate public MQTT port is required. The server and ESP32 validation state is in [MQTT staging validation](docs/mqtt-staging-validation.md). Per-device production credentials and ACL lifecycle remain onboarding prerequisites.

- [Prior hardware/connectivity qualification](docs/hardware-connectivity-qualification.md): risk/test research retained; revision 4 overrides MCU choice and phase order.
- [Home gateway architecture](docs/home-gateway-architecture.md): fleet baseline; revision 4 governs ESP32 + SIM800C and revision 5 governs onboarding.
- [Current requirement amendment](docs/requirements-home-gateway.md): overrides conflicting original hardware/deployment requirements.
- [Original engineering review](docs/engineering-review.md): retained baseline; superseded sections are explicitly identified.
- [Original project requirements](docs/requirements.md)
- [Architecture decisions](docs/decisions/README.md)
- [Progress and next steps](docs/progress.md)
- [Customer backend and PostgreSQL deployment](infrastructure/smsrelay-customer/README.md): production API, schema migrations, tenant RLS and remaining worker/security milestones.
- [Prototype device hello and MQTT validation](docs/device-enrollment-validation.md): time-limited, device-bound HTTPS hello followed by a staging MQTT health publish; no SMS, ownership claim, command processing, or production MQTT identity.

## Run the foundation tests

Requires Node.js 22.21 or newer; production target is a patched Node 24 LTS.

```sh
npm test
```

No installation or external services are needed. The test command uses Node's experimental TypeScript stripping on Node 22; it does **not** typecheck. Full compiler/linter/build and container integration gates must be added before service implementation is considered validated.

`packages/sms-core/src/segments.ts` plans GSM-7 or strict UCS-2 text with at most ten parts. It counts GSM extension characters as two septets and packs each part without splitting an escape sequence. BMP Persian and mixed-language messages are supported. Non-BMP characters (including many emoji) are rejected explicitly until a tested modem-compatible policy exists. This is a segment planner, not a PDU encoder.
