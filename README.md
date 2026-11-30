# MsgFlow

Distributed, customer-owned home SMS gateways connected to the MsgFlow cloud, in early development. Current recommendation: ESP32-C3 with a region-qualified LTE Cat-1 SMS modem; SIM800C is a conditional 2G laboratory reference. Neither hardware path is bench-qualified yet.

## Current state

The formal Hardware and Connectivity Qualification (HCQ) phase is defined. Desk assessment is complete; formal bench work and further firmware/infrastructure implementation have not started. The existing Phase 2 foundation is preserved: a pure TypeScript SMS segmentation planner and its unit tests. Backend, dashboard, embedded firmware, MQTT runtime, persistence, real modem adapter and deployment are **not implemented**. The user reports successful independent SIM800 operation on their local network; exact variant/operator and test coverage are pending. No repository implementation or engineering-run hardware test is claimed from that report.

- [Current hardware/connectivity qualification](docs/hardware-connectivity-qualification.md): MCU comparison, operator/2G risks, TLS, OTA/recovery, provisioning, cost matrix and formal qualification gates. Revision 3 takes precedence over earlier hardware recommendations and milestone order.
- [Home gateway architecture](docs/home-gateway-architecture.md): outbound connectivity, protocol evaluation, provisioning, offline reliability and fleet scaling; original ESP8266 target is superseded by the revision 3 recommendation.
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
