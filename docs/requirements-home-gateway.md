# Requirement amendment: customer home gateways

Revision 2, 2026-11-30. This amendment supersedes conflicting portions of the [preserved original brief](requirements.md). All other requirements remain active. Design and acceptance details: [home gateway assessment](home-gateway-architecture.md).

Revision 3 qualification amendment: the user requests formal comparison and qualification before implementation. [HCQ](hardware-connectivity-qualification.md) recommends ESP32-C3 and a region-qualified LTE Cat-1 production candidate, while retaining SIM800C as a conditional laboratory reference. The ESP8266 + SIM800 target below is historical input, not a finalized procurement mandate. Required HCQ evidence includes TLS memory/validation, operator viability, reconnection, signed OTA/rollback, secure claim/provisioning and cost/production review. Firmware and infrastructure implementation remain deferred. Country/operator and exact SKU acceptance are pending.

1. Customers can register multiple personal gateways in their own organization. The platform must support multiple customers from MVP; initial hardware has one modem/SIM per device. Advanced shared routing remains out of scope.
2. Requested hardware qualification target is ESP8266 + SIM800-family modem using local home Wi-Fi for internet and the SIM for SMS. This replaces the Linux SBC/LTE baseline for this hardware profile. LTE is not a SIM800 capability; market viability requires verified local 2G service.
3. Devices initiate authenticated encrypted outbound connections to a configurable cloud domain. No static customer IP, inbound router rule, port forwarding or customer dynamic DNS is required.
4. Support secure provisioning/claiming, device authentication/revocation, ownership isolation, capability reporting, monitoring, remote commands, status, reconnection and recovery after changed IP addresses.
5. Evaluate MQTT versus alternatives before implementation. Recommended transport is conditional on exact MCU client, TLS and modem tests; no shared fleet credentials or disabled peer verification.
6. Cloud durably queues work while devices are offline. Local execution/result/receive storage is bounded and power-loss-aware. Define expiry, application acknowledgements, duplicate suppression and explicit unknown outcomes. Never promise exactly-once physical SMS transmission or unlimited offline reception.
7. Modem variant, firmware, UART/power configuration, SIM and operator behavior may differ. Device capabilities and qualified profiles govern behavior; do not assume one universal SIM800 configuration.
8. Preserve completed code and tests, including GSM-7/UCS-2 segmentation. The cloud technology baseline and tenant/data/security requirements continue unless explicitly revised.
9. Before further architecture implementation, deliver this assessment, changed decisions, risks and staged plan. Hardware/firmware, broker, infrastructure and domain deployment are not part of this change.

Additional MVP acceptance: two isolated tenants with multiple registered devices; secure claim/revocation; dynamic-IP/CGNAT reconnection without router changes; bounded offline queue/replay; power loss around submission; per-device SIM/operator profile tests; no duplicate resend after ambiguous outcome. Original hardware acceptance criteria apply through the revised embedded profile, not Linux-specific tooling.
