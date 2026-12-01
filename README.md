# MsgFlow

Distributed, customer-owned home SMS gateways connected to the MsgFlow cloud. **The first prototype uses the user's existing ESP32 development board + SIM800C with ESP-IDF.** No ESP32-C3/ESP8266 switch is planned for this prototype. Exact ESP32 board and modem carrier remain to be identified.

**Approved hardware (2026-12-01): existing ESP32 + SIM800C, ESP-IDF, home Wi-Fi uplink and outbound MQTT over TLS. No different MCU, Linux SBC or modem may be adopted without explicit user approval.** See [ADR-019: decision provenance and approval boundary](docs/decisions/README.md#adr-019-hardware-approval-and-provenance--accepted).

## Current state

Phase A software preparation: an ESP-IDF 5.5.2 diagnostic project and opt-in UART jumper test are implemented. Startup and gated UART diagnostics are documented in the firmware README. Physical Phase A validation is pending; Phases Bâ€“F have not started. The TypeScript SMS planner/tests are preserved. AT modem driver/registration, SMS firmware, Wi-Fi/MQTT, provisioning, backend and dashboard remain unimplemented. The user's prior local SIM800 success is recorded separately from repository/HIL verification.

- [Current firmware architecture and Aâ€“F roadmap](docs/firmware-architecture.md)
- [First-time setup and secure ownership design](docs/device-onboarding.md): browser flow, state machine, local HTTPS/PKI gate, API/MQTT contracts, reset/transfer and LED/button behavior. Architecture only; not implemented.
- [Authoritative wiring table](hardware/prototype/esp32-sim800c.md#conditional-pin-assignments), [power requirements](hardware/prototype/esp32-sim800c.md#power-and-protection), and [board photos/markings needed](hardware/prototype/esp32-sim800c.md#inspection-evidence-required). Proposed pins are not verified for the exact boards.
- [ESP-IDF build instructions](firmware/esp32/README.md)

- [Prior hardware/connectivity qualification](docs/hardware-connectivity-qualification.md): risk/test research retained; revision 4 overrides MCU choice and phase order.
- [Home gateway architecture](docs/home-gateway-architecture.md): fleet baseline; revision 4 governs ESP32 + SIM800C and revision 5 governs onboarding.
- [Current requirement amendment](docs/requirements-home-gateway.md): overrides conflicting original hardware/deployment requirements.
- [Original engineering review](docs/engineering-review.md): retained baseline; superseded sections are explicitly identified.
- [Original project requirements](docs/requirements.md)
- [Architecture decisions](docs/decisions/README.md)
- [Progress and next steps](docs/progress.md)

## Run the foundation tests

Requires Node.js 22.21 or newer; production target is a patched Node 24 LTS.

```sh
npm test
```

No installation or external services are needed. The test command uses Node's experimental TypeScript stripping on Node 22; it does **not** typecheck. Full compiler/linter/build and container integration gates must be added before service implementation is considered validated.

`packages/sms-core/src/segments.ts` plans GSM-7 or strict UCS-2 text with at most ten parts. It counts GSM extension characters as two septets and packs each part without splitting an escape sequence. BMP Persian and mixed-language messages are supported. Non-BMP characters (including many emoji) are rejected explicitly until a tested modem-compatible policy exists. This is a segment planner, not a PDU encoder.
