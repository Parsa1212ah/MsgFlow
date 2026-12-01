# Architecture decision register

Revision 5, 2026-12-01: ADR-016–018 and [onboarding architecture](../device-onboarding.md) govern browser setup/claim/reset design. They extend ADR-015 without changing hardware or implementing provisioning.

**Current authority: revision 4, ADR-015 and [firmware architecture](../firmware-architecture.md). Existing ESP32 + SIM800C is selected by the user. Earlier ESP32-C3/LTE recommendations are historical future-product research, not current prototype instructions.**

2026-11-30. Accepted decisions apply to future implementation; they do not assert that services exist.

Revision 2: [home gateway assessment](../home-gateway-architecture.md) supersedes original hardware/agent/transport assumptions. ADR-007 records the historical ESP8266 proposal; ADR-015/019 govern hardware. Original decision text is retained for traceability.

Revision 3: [HCQ](../hardware-connectivity-qualification.md) and ADR-011–014 record historical recommendations and qualification research, not hardware approval. ADR-007's ESP8266 target is superseded as the recommended new-product MCU. For the approved ESP32, qualify mTLS first; alternatives require explicit review. No hardware acceptance or firmware implementation is implied.

## ADR-001: Modular monolith — accepted

Revision 2: multiple tenants/devices are now an MVP requirement; the modular monolith/outbox decision still applies. One modem/SIM remains the per-device limit, not a platform limit.

Context: one gateway needs coherent transactions, not distributed service ownership. Decision: NestJS modules, with a separate worker process sharing domain code, PostgreSQL and a transactional outbox. Alternative: microservices. Consequence: simpler consistency and operations; scale workers independently before splitting services.

## ADR-002: Durable submission boundary — accepted

Context: MQTT QoS and queue retries cannot guarantee exactly-once cellular transmission. Decision: persist commands and segment submission intent on device; uncertain outcomes stop automatic retries. PostgreSQL keeps attempts and evidence separately. Alternative: retry all timeouts. Consequence: some messages require manual reconciliation, preventing silent duplicate sends.

## ADR-003: MQTT device certificates — amended, feasibility gate

Current target: mTLS on ESP32; memory/handshake feasibility must be measured on the identified board. ADR-008 specifies the compatibility profile and controlled alternative evaluation. Do not assume a Linux TLS implementation fits the MCU.

Context: a compromised device must not impersonate another gateway. Decision: unique client certificate, broker-bound identity, exact device topic ACL, TLS and application result acknowledgement. Alternative: shared broker password. Consequence: certificate provisioning/renewal/revocation are mandatory operational work.

## ADR-004: Raspberry Pi research — never approved; corrected by ADR-019

Assistant-proposed alternative, never approved by the user: Raspberry Pi 4 + Quectel EG25-G Mini PCIe on powered USB carrier, Ethernet uplink first. Alternative: SIM7600 regional USB board or industrial SBC. Reason: documented Linux/AT support and hardware abstraction. Procurement requires country/operator, exact carrier power/reset data, price/availability and certification verification. No hardware has been tested.

## ADR-005: Encoding policy — accepted

Decision: GSM default alphabet plus extension table; otherwise strict UCS-2 BMP text. Six-byte UDH with 8-bit concatenation reference gives 153 septets or 67 UCS-2 units per multipart segment. Never split a GSM escape sequence. Reject non-BMP emoji and unpaired surrogates explicitly in v1; do not pretend UTF-16 surrogate pairs are universally supported UCS-2. Persian BMP text is supported. No normalization/transliteration. Reference reuse requires bounded per-SIM allocation in the future PDU adapter. National language shift tables and binary SMS are deferred.

Alphabet reference: [ETSI TS 123 038 / 3GPP TS 23.038](https://www.etsi.org/deliver/etsi_ts/123000_123099/123038/18.00.00_60/ts_123038v180000p.pdf). Segment capacities assume the stated concatenation header; extra UDH fields require recalculation.

## ADR-006: Software release selection — accepted with validation gate

Revision 2: Node/TypeScript applies to cloud and existing tests only. Embedded firmware is C/C++ with a pinned qualified SDK/toolchain; SQLite/systemd are not MCU dependencies.

Decision: target Node 24 LTS, strict TypeScript ESM; Nest/PostgreSQL/Prisma/Redis/BullMQ/Next baseline in review. Use dependency-free Node tests for first pure domain package. Installed Node 22.21 can execute these tests; stripping types is not typechecking. Resolve and lock exact third-party patches before adding services; current Nest generator exceeds installed runtime requirements. No dependency or deployment compatibility is claimed from documentation alone.

## ADR-007: Earlier ESP8266 home-device proposal — superseded by ADR-015

Context: customer-owned home hardware replaces a centrally operated Linux gateway. Historical proposal: qualify ESP8266 + SIM800 with outbound Wi-Fi cloud connectivity, UART modem abstraction, finite flash journal and watchdog. SIM800 is 2G; ESP8266 is NRND. Any future alternate MCU/LTE evaluation requires explicit user approval. Consequence: operator coverage, power, TLS memory and lifecycle gates precede product commitment. Domain and hosting remain configurable. See assessment for manufacturer sources.

## ADR-008: MCU transport — proposed pending bench validation

Decision: prefer MQTT 3.1.1 over verified TLS with per-device mTLS, clean sessions and cloud-owned backlog; MQTT 5 is optional, not required. Compare HTTPS polling if measured constraints require it. Token-over-verified-TLS is an explicit fallback evaluation if mTLS cannot fit, never a shared fleet credential. Commands are never retained. One segment per command and 2 KiB total packet ceiling replace 32 KiB body packets. Consequence: application expiry, reconciliation and acknowledgements supply reliability independently of broker sessions. Endpoint and CA rotation need configuration and tests.

## ADR-009: Bounded embedded execution journal — accepted design, unimplemented

Decision: cloud owns unsent work; device journals execution boundaries, results and incoming events with torn-write detection and bounded storage. Unknown outcomes never auto-resend. Reconnection replays results before new commands; execution tombstones plus expiry and trusted time guard late duplicates. Alternative SQLite/Linux storage does not apply to the ESP32 firmware. Consequence: flash endurance/power-cut tests and capacity backpressure are release gates; no unlimited offline or exactly-once claim.

## ADR-010: Customer ownership and fleet isolation — accepted design, unimplemented

Decision: per-device bootstrap/operational identities, authenticated one-time claim, physical confirmation, unique active owner, ownership generation, exact topic ACL and server-side tenant authorization. Customer-selected device/default only; no cross-customer SIM routing. Transfer/reset must revoke old access and reconcile pending commands. Consequence: multi-tenant/multi-device tests enter MVP; complexity of advanced routing remains deferred.

## ADR-011: Prefer ESP32-C3 — superseded for this prototype by ADR-015

Context: ESP8266 memory, lifecycle and secure recovery constraints are material for unattended customer devices. Historical assistant recommendation, not adopted: consider a supported ESP32-C3 module with at least 4 MiB flash, selecting 8 MiB if measured image/journal layout requires it. In that historical comparison classic ESP32 was called an alternate; ADR-015 now makes the existing ESP32 primary. ESP8266 remains future comparison research only. Consequence: C/C++ ESP-IDF firmware is planned, exact SKU/SDK and memory/power tests are mandatory. No purchase or toolchain implementation in this phase.

## ADR-012: LTE modem comparison — unapproved alternative research

Historical assistant recommendation: compare SIM800C with a SIMCom A7672 regional LTE Cat-1 candidate. This was not approval to replace SIM800C, which is the approved prototype modem. Any alternate modem work requires explicit user approval. No global suffix is selected without country/operator data. LTE-only SMS, PDU/Unicode, firmware and operator-plan compatibility must be proven, not inferred from LTE/VoLTE labels. Consequence: 2G sunset, regional bands, price/lifecycle quotes and real-network tests can block SKU approval while software architecture remains independent.

Evidence update: user reports successful local SIM800 testing. Retain that existing module for the local prototype; exact variant/operator and test scope are unspecified. SIM800C is a documented reference recommendation, not an assertion about the user's module. No repeat test or long-term network guarantee is inferred.

## ADR-013: Formal HCQ phase — accepted workflow

Decision: insert HCQ-0 desk assessment through HCQ-5 operator pilot ahead of further product implementation. Measure TLS/heap/power, reconnects, flash durability, ownership and OTA/recovery. All benchmarks and cost allowances are labeled estimates until observed/quoted. Historical consequence: this assessment was documentation only; ADR-015 subsequently authorized Phase A, and production awaits recorded gate sign-off. Existing planner/tests remain unchanged.

## ADR-014: Signed dual-slot OTA and controlled recovery — proposed, unimplemented

Decision: qualify inactive-slot HTTPS updates, signed firmware, secure boot/flash encryption, bounded first-boot verification and rollback to a still-permitted image. Separate journal/config, maintain rollback-compatible data, stage signing-key rotation, and advance anti-rollback security versions deliberately. Physical service recovery must be tested with final eFuse/debug restrictions. Consequence: no assumed factory-image capacity or unrestricted UART recovery; irreversible provisioning is a later explicit manufacturing step.

## ADR-015: Existing ESP32 + SIM800C and gated A–F implementation — accepted

User decision: use the existing ESP32 development board and SIM800C, not C3/8266. ESP-IDF 5.5.2 is installed and is the Phase A build baseline. Exact board/carrier remains unknown. Implement safe diagnostics and a separately enabled finite UART loopback; no modem pin drive by default. Conditional classic ESP32 profile uses UART1 GPIO25/26, reserving GPIO27 for later transistor PWRKEY control. Final physical wiring requires board confirmation. Phase B AT driver/initialization follows only after Phase A hardware acceptance; C SMS, D Wi-Fi/mTLS, E cloud registration/execution, F resilience/OTA. Previous HCQ evidence requirements remain applicable without forcing a hardware replacement. Preserve existing SMS planner/tests and uncertain-send protection. No automatic flash, eFuse change or raw credential logging.

## ADR-016: Browser setup with authenticated credential endpoint — proposed, feasibility gate

Recommend a unique-password SoftAP and discovery-only captive HTTP with per-device browser-trusted HTTPS for Wi-Fi credentials. Reject open AP/plaintext forms, certificate-warning bypass and shared wildcard keys. ESP-IDF Security 2 is useful with a trusted client but does not authenticate JavaScript delivered over insecure HTTP. Per-device local-server PKI, renewal and public signed certificate-repair packages for offline/shelf-expired devices must pass browser/security/usability tests before release. If infeasible, review a trusted companion fallback explicitly; do not lower security silently. No final domain hardcoded and no provisioning code added.

## ADR-017: Separate provisioning, identity and ownership — accepted design, unimplemented

Wi-Fi configuration remains device-local; factory identity authenticates hardware; claim token + logged-in authorized organization + fresh device physical confirmation binds ownership transactionally. QR contains public setup alias/URL or a separate concealed one-use expiring token, never permanent credentials. Claim deadline, idempotency, exact-topic bootstrap ACL and ownership generation prevent races/replay/tenant crossing. Customer cloud authentication is never collected by the device portal. Normal SMS privileges activate only after authoritative cloud binding.

## ADR-018: Configuration reset is not ownership release — accepted design, unimplemented

Local reset clears Wi-Fi/sessions/preferences after deliberate button confirmation, retaining factory identity, ownership and unresolved submission evidence. Repeated connectivity failure does not expose an owned device's AP automatically. Resale requires authenticated owner release, credential revocation, journal/data reconciliation, generation change and fresh claim; offline transfer stays pending. This prevents theft via reset and duplicate sends from erased evidence, at the cost of a separate explicit release workflow.

## ADR-019: Hardware approval and provenance — accepted

2026-12-01, explicit user correction. The approved initial prototype is the existing **ESP32 + SIM800C**, running **ESP-IDF** in a standalone customer-home device. Home Wi-Fi supplies the outbound internet connection to a configurable cloud domain using **MQTT over TLS**; SIM800C supplies cellular SMS. Cellular internet fallback is not part of this approval. Exact board/carrier, power interface and pin mapping still require inspection and physical validation.

Investigation: the preserved original brief's section 5 contained “One Linux-based SBC” and SIM7600/Quectel candidates. It did not select Raspberry Pi 4 or EG25-G. The assistant introduced that specific combination in engineering-review.md sections 5–7, then incorrectly wrote “selected prototype architecture” and recorded it as a decision in ADR-004. That was an assistant inference promoted to approval, not a user decision. Subsequent amendment headers left contradictory current-authority statements in place. The user's explicit hardware instructions are controlling; the original brief is retained as historical source material, not hardware authorization.

Disposition: Pi/EG25-G, industrial SBC, ESP32-C3, ESP8266 and alternative LTE modem comparisons are retained as unapproved research. No different MCU, Linux SBC or modem may be introduced into implementation, procurement or the active roadmap without explicit user approval. A qualification failure blocks the affected gate and is reported to the user; it does not authorize an automatic hardware substitution.

Implementation authority remains ADR-015 and firmware-architecture.md: A hardware validation, B SIM800C AT/registration, C SMS, D Wi-Fi/TLS/MQTT, E cloud registration/execution, F reliability/OTA/integration. Existing software, tests, onboarding design and uncertain-submission protection are preserved. Phase A physical acceptance remains pending; no new wiring or hardware test result is asserted by this correction.
