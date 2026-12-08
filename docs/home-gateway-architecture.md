# Distributed home gateway assessment — revision 2

> Revision 5 (2026-12-01): [device onboarding architecture](device-onboarding.md) now governs browser-based Wi-Fi setup, HTTPS/PKI feasibility, claim security, recovery/reset, LED/button behavior and D/E onboarding milestones. It is design-only and preserves revision 4 ESP32 + SIM800C/Phase A gates; conflicting earlier provisioning sketches are historical.

> Revision 4 (2026-11-30) supersedes conflicting hardware and sequencing statements below: the user selected the existing ESP32 + SIM800C, with ESP-IDF and gated Phases A-F. No C3/ESP8266 migration. See [current firmware architecture](firmware-architecture.md) and [hardware wiring/HIL specification](../hardware/prototype/esp32-sim800c.md). Phase A software preparation is authorized; physical acceptance remains pending. Earlier recommendations are preserved as history.

Date: 2026-11-30. Status: proposed architecture and qualification plan, not firmware implementation. This revision takes precedence over conflicting hardware, agent and transport assumptions in the [original engineering review](engineering-review.md). [Requirement amendment](requirements-home-gateway.md) defines the new product scope. Existing SMS segmentation and tests remain unchanged.

> HCQ retains alternative hardware research and qualification criteria. It does not select hardware or override ADR-015/019 and the firmware A–F roadmap.

## Recommendation and decision changes

Adopt a cloud-managed fleet of customer-owned devices, each with the existing ESP32, one SIM800C modem and one SIM initially. The ESP32 uses home Wi-Fi for cloud connectivity; SIM800 provides cellular SMS. No GPRS internet fallback is assumed. Keep a hardware-independent protocol so any explicitly user-approved future hardware can be qualified without changing customer API contracts.

Recommend outbound MQTT over TLS, subject to a hardware feasibility gate. Keep the backend modular monolith, PostgreSQL/outbox, Redis/BullMQ, tenant isolation and conservative SMS outcome model. Do not restart the repository or port the TypeScript package onto the MCU.

| Earlier proposal / assumption | Current direction / reason |
| --- | --- |
| Pi + EG25-G/Linux proposal (never approved) | Existing ESP32 + SIM800C with ESP-IDF; SIM800C requires 2G, not LTE |
| Node agent, SQLite, systemd, USB | C/C++ firmware, bounded flash journal, MCU watchdog and UART adapter |
| One gateway platform MVP | Multiple tenants and devices in MVP; one modem/SIM per device, no cross-customer routing |
| MQTT 5 with persistent 24-hour session | MQTT 3.1.1 compatibility profile, clean sessions, cloud-owned offline backlog; MQTT 5 optional later |
| 32 KiB body command | At most 2 KiB complete MQTT packet; one prepared SMS segment per command |
| Device certificates assumed deployable | mTLS remains preferred; qualify handshake/heap first, never disable TLS validation to fit memory |
| Local 24-hour buffering target | Explicit finite storage budget and backpressure; duration depends on traffic |
| Domain/infrastructure selection | Runtime configuration and managed trust rotation; no hardcoded IP |
| Encoding/lifecycle/outbox/security boundaries | Preserved; extend tests across firmware and server |

## Hardware feasibility and product risks

ESP8266-specific measurements below are retained alternative research, not ESP32 budgets or implementation instructions. Qualify the actual ESP32 board with the current firmware and wiring specifications.

Espressif lists ESP8266EX as NRND, up to 160 MHz, with roughly 50 kB available heap plus data in the documented connected-station configuration. It uses external flash and 2.4 GHz Wi-Fi. These are vendor constraints, not measured free heap for MsgFlow. Exact module and flash size must be identified. [ESP8266EX datasheet](https://documentation.espressif.com/0a-esp8266ex_datasheet_en.html)

The ESP8266 Arduino BearSSL documentation describes approximately 6 kB secondary stack and 22 kB per-connection buffers. MFLN can reduce buffers only when negotiated with a compatible server; shrinking an MQTT packet does not constrain TLS record size. TLS handshakes and client authentication must be profiled alongside UART handling. Use one TLS connection at a time, bounded allocations and certificate chains; never use insecure certificate acceptance. [BearSSL documentation](https://arduino-esp8266.readthedocs.io/en/latest/esp8266wifi/bearssl-client-secure-class.html)

SIMCom's SIM800C supports GSM/GPRS, 850/900/1800/1900 MHz, UART and SMS text/PDU modes. It is not an LTE modem. The listed bare-module supply is 3.4–4.4 V; this is not a safe input-voltage specification for every SIM800 breakout. Operator service and the exact modem variant/firmware must be qualified separately. [SIM800C manufacturer page](https://en.simcom.com/product/SIM800C.html)

SIMCom's SIM800 hardware guide describes transmit bursts up to 2 A. Design a dedicated regulated modem supply, adequate local capacitance, short return paths, antenna clearance and verified UART level conversion. Never assume an ESP board's 3.3 V rail can power the modem. Measure VBAT at the module during registration and transmission. [SIMCom hardware guide, regional distributor copy](https://www.simcombaltic.com/pdf/SIM800_Hardware%20Design_V1.10.pdf)

| Risk | Consequence | Qualification / mitigation |
| --- | --- | --- |
| 2G unavailable or withdrawn | No SMS even with working Wi-Fi | Per-country/operator coverage and service-lifetime checks before sales; report market blockers; alternative modem qualification needs explicit user approval |
| Small/fragmented heap | TLS failure, reset, missed UART data | Measure minimum free heap and largest block through repeated handshakes, receive bursts and modem operations |
| TLS CPU stalls / blocking AT code | UART overrun or watchdog reset | Nonblocking state machine, bounded RX ring, hardware UART, short cooperative work slices; handshake only when modem is idle where possible |
| Flash exhaustion / wear | Lost results or duplicate risk | Append-only journal, CRC/commit records, bounded compaction and endurance budget; never write every heartbeat |
| Brownout at submission | Ambiguous SMS outcome | Power integrity + write-ahead evidence; mark unknown, do not resend |
| Home Wi-Fi incompatibility | Device cannot connect | Publish supported 2.4 GHz security modes; test WPA2-Personal; do not promise 5 GHz-only, enterprise or captive-portal support |
| Physical credential extraction | Device impersonation | Unique revocable credentials, minimal scopes, suspicious-session alerts; no tamper-proof claim |
| Fleet update failure | Unserviceable devices | Signed release design and wired recovery initially; OTA/rollback requires measured partition and bootloader support |

Qualify the existing ESP32 + SIM800C for the initial prototype. SIM800C 2G availability and service lifetime remain release gates. ESP8266 lifecycle research does not justify replacing the approved ESP32; any alternative MCU or modem requires explicit user approval.

## Cloud and network architecture

```mermaid
flowchart LR
  Customer[Customer / REST client] --> HTTPS[Configurable HTTPS domain]
  HTTPS --> API[NestJS tenant-scoped API]
  API --> DB[(PostgreSQL + outbox)]
  DB --> Worker[Fair per-device scheduler]
  Worker <--> Queue[(Redis / BullMQ)]
  Worker --> Broker[MQTT TLS endpoint]
  HomeA[Home A ESP32 + SIM800C] -->|Outbound TLS through NAT| Broker
  HomeB[Home B ESP32 + SIM800C] -->|Outbound TLS through NAT| Broker
  HomeA <--> SIMA[UART / SIM800 / SIM]
  HomeB <--> SIMB[UART / SIM800 / SIM]
  Broker --> Ingest[Result / event ingestion]
  Ingest --> DB
```

Cloud commands travel back over the device-initiated connection. No listener exposed on the customer's router, no UPnP, no port forwarding, no static home IP, no device dynamic DNS. CGNAT is compatible with this outbound model. DHCP/public-IP changes close old connections; firmware reconnects and re-resolves the configured broker hostname. Reachability requires power, working Wi-Fi, internet, DNS and cloud service; an offline device is not instantly reachable.

Broker hostname, port, TLS server name, HTTPS enrollment URL, trust anchors and configuration version are configuration fields, not constants tied to a provider. Use separate API and broker DNS names even if initially hosted together. Domain/certificates can be supplied later. CA trust and hostname verification prevent DNS spoofing from authenticating a fake broker. Endpoint/trust changes require authenticated, versioned configuration; keep overlapping trust during planned rotation and retain a recovery path.

Approved device transport: MQTT over secure WebSocket (WSS) at the configurable broker hostname on HTTPS port 443, path `/mqtt`. The existing reverse proxy routes the dedicated `mqtt.smsrelay.ir` hostname to a loopback-only Mosquitto WebSocket listener. Devices make outbound connections through normal HTTPS egress; no customer router port-forward or additional public server port is required. Native MQTT/TLS on 8883 remains an evaluated alternative only and is not the selected path. Never downgrade to plaintext.

## Transport evaluation

| Option | Fit | Decision |
| --- | --- | --- |
| MQTT 3.1.1 / WSS | Small framing, push, keepalive, last will; uses standard outbound HTTPS port and existing WebSocket-aware proxy | Selected MCU baseline; verify proxy, TLS, QoS and actual device reconnect behavior |
| MQTT 5 / TLS | Adds message expiry and flow/session controls | Optional capable profile; correctness must not rely on these extensions |
| HTTPS polling | Simple routing through common firewalls; repeated polling/load or long-lived request needed | Fallback candidate if measured MQTT constraints warrant it; same durable command IDs |
| Native MQTT/TLS on 8883 | Direct broker transport | Not selected for deployment because it requires a separately reachable public port |
| SIM800 GPRS transport | Separate internet path | Outside initial scope; firmware/TLS/operator data behavior differs |

MQTT QoS 1 permits duplicates; QoS 2 does not provide exactly-once physical modem execution. MQTT packet IDs are not business deduplication IDs. [OASIS MQTT 3.1.1 specification](https://docs.oasis-open.org/mqtt/mqtt/v3.1.1/os/mqtt-v3.1.1-os.html)

Select an embedded client only after verifying inbound and outbound QoS 1, packet bounds, keepalive, TLS adapter behavior and reconnect state. Do not assume every Arduino MQTT library supports QoS 1 publication. Mosquitto remains the initial broker candidate; horizontal broker HA is not provided merely by adding replicas behind a load balancer.

## Identity, onboarding and tenant isolation

Provision each unit with a random device ID and unique bootstrap credential or client certificate using a controlled provisioning process. A MAC address or printed serial is an identifier, not a secret. For the first lab stage, inject per-device certificates over a trusted wired connection. No shared fleet password.

Proposed customer flow:

1. Physical setup action enables a short-lived local Wi-Fi setup mode, protected by a unique setup secret. Disable it on completion/timeout; do not expose permanent unauthenticated administration.
2. Customer supplies Wi-Fi settings locally. Device validates the configured cloud endpoint over TLS and authenticates with its bootstrap identity. Bootstrap ACL permits enrollment only, not SMS commands or other devices' topics.
3. Customer logs in to MsgFlow and redeems a high-entropy, one-use claim code tied to the unit. Require device-side physical confirmation/challenge to reduce stolen-label claims; rate-limit attempts.
4. Cloud atomically binds the unclaimed device to the authenticated organization, issues/activates its operational identity and topic ACL, and consumes the claim. Concurrent claims cannot create two owners.
5. Device proves operational connectivity and reports capabilities before sending is enabled. Revoke bootstrap permission after successful activation.

mTLS is preferred; certificate private keys are unique and revocable. If profiling proves mTLS infeasible, evaluate a unique high-entropy device token over fully verified server-authenticated TLS as a documented alternative, with broker-side hashing and rotation. This is a decision gate, not permission for a shared secret or insecure TLS. Enrollment and MQTT handshakes can run sequentially to avoid two TLS sessions.

Cloud authorization maps authenticated device identity to current organization/ownership generation. Device-supplied organization, SIM ownership and topic fields are not authority. Broker ACL permits subscribe only to own commands/acknowledgements/config and publish only own results/incoming/status/events. Backend ingestion verifies active binding and supported schema; public clients never receive privileged broker credentials.

Device transfer requires owner release or explicit recovery procedure, revoked old credentials, drained/reconciled pending work and a new ownership generation. Factory reset cannot silently transfer ownership or resurrect commands. Old events remain associated with their original owner, never displayed to a new owner. Revocation must disconnect existing sessions as well as reject new ones. Customer devices are untrusted: reported SMS success is device evidence, not proof against a malicious owner or proof of carrier delivery.

## Command delivery, offline behavior and duplicate prevention

PostgreSQL remains the durable backlog. API acceptance reserves quota and writes outbox atomically. Fair workers dispatch only to the selected tenant-owned, ready device; queue depth and age are bounded per organization/device. No automatic routing to another customer's SIM. If the tenant has more than one device and no explicit default, require deviceId rather than arbitrarily choosing a SIM.

ESP profile uses a stable client ID with clean MQTT sessions, subscribes again, then publishes readiness. Broker offline queues and retained commands are disabled. On reconnect, replay unacknowledged results first, reconcile unresolved command IDs with the cloud, then accept new work. Losing broker memory must not lose accepted SMS requests. Redeliver only the same immutable command ID/hash for a pending execution; no new attempt merely because PUBACK or a result was lost.

One segment command outstanding per device, with a bounded durable journal. Cloud uses the existing planner, then a future tested PDU encoder creates one segment per command. Each envelope includes protocol/profile version, command ID, message ID, device ID, ownership generation, modem/SIM assignment generation, segment index/count, issuedAt/expiresAt, canonical payload hash and encoded PDU. Device validates destination/PDU bounds against command policy before serial transmission. A complete packet including topic and JSON must fit 2 KiB; exact schema, escaping and worst-case size require contract tests. Do not send ten message parts or a full JSON document tree at once. Multipart reference allocation and TP-MR correlation must be implemented before real submission.

Persist `received` and then `submission_started` before any irreversible modem submission. Append result after a definitive AT outcome; a crash with submission_started and no result becomes unknown. CRC and atomic commit markers detect torn writes. Journal corruption or storage failure disables sending and triggers recovery, not automatic formatting. Flash compaction preserves committed records across power loss. Both command ID and (ownership generation, message ID, segment index) prevent duplicate execution under different command IDs.

An identical duplicate returns prior state/result. Same ID with different hash is rejected. A modem timeout after submission is unknown; no automatic resend or failover. Retry only demonstrably pre-submission temporary failures. If one multipart segment becomes unknown, pause subsequent parts and report partial/unknown evidence. Do not claim whole-message delivered unless every part has correlated reliable delivery evidence.

Server result acknowledgement is sent only after DB commit and deduplication. MQTT PUBACK alone does not release a device journal record. Keep compact execution tombstones through command expiry plus replay/skew horizon; never evict unresolved results to make space. Cloud never renews an old command's deadline or reuses its ID. Fresh authenticated time and reconciliation are required after reboot; expired old commands cannot execute after tombstone eviction. Bounded tombstone capacity and maximum throughput must be co-designed and tested.

No new remote send starts while disconnected. A command already at the modem submission boundary may finish and journal its outcome; expiry or remote cancel cannot unsend it. Cloud cancels/expires only known unsubmitted work. Offline/uncertain dispatched work is reconciled, not falsely marked cancelled. Emergency stop immediately prevents cloud dispatch; an already-disconnected device cannot receive an instantaneous revocation, so command deadlines and local admission checks bound exposure.

Incoming SMS remains in modem/SIM storage until its event is durably recorded. Device uploads a bounded PDU/event at a time; cloud deduplicates event IDs and assembles multipart messages. Delete modem storage only after cloud commit acknowledgement (or a separately qualified durable local handoff). Protect against storage-index reuse and restart between deletion and journal update; do not use sender/body/time alone as identity. Full storage produces an alert and explicit loss risk: neither modem memory nor flash provides unlimited offline reception. Proposed minimum qualification budget: 32 pending receive events and 16 command/result records, sized from actual record/partition measurements; this is not a 24-hour guarantee.

## Connection, time and reliability policy

Independent state machines: Wi-Fi, DNS/TLS/MQTT, SIM/registration, AT executor and journal. Report cloud connectivity separately from modem readiness. Use bounded exponential backoff with full jitter (initial 1 s, cap 5 min) and randomized startup; authentication failures wait for credential repair rather than repeatedly hammering the broker. Keepalive proposal 60 s, health heartbeat 60 s ± jitter, offline assessment after 180 s plus broker disconnect evidence. Presence includes boot ID/session generation so old retained status cannot mark a newer connection offline or online incorrectly.

Do not write heartbeats to flash. Feed watchdog only when control loops make progress, not from a blind timer. Bound modem resets (initial proposal three per 15 minutes) then quarantine. SIM PIN retries require explicit configuration and must not consume all attempts. Save reset reason, minimum heap, queue occupancy and sanitized modem error codes for diagnostics.

Certificate validity and command expiry require a credible clock. Persist a trusted time floor, reject rollback and reconcile with authenticated cloud time after connection. Unauthenticated SNTP alone is not authorization to execute old commands. Cold-start TLS/time bootstrap needs a tested provisioned trust strategy (for example pinned bootstrap public key and nonce-bound signed time), not a global skip-validation flag. Fail closed for sending until time is trusted. Clock rollover and prolonged power loss are mandatory tests.

## Fleet scaling and cloud changes

Add DeviceClaim, credential lifecycle, capability/profile, ownership history and modem/SIM assignment generation to the data model. Enforce unique active owner per device, composite tenant foreign keys, scoped repositories and RLS. Result ingestion must reject old-generation sends while retaining historical evidence for reconciliation. Add claim/revoke/release/capability endpoints with owner/admin authorization and audit records; no firmware trust in client-selected tenant IDs.

Minimal deterministic routing selects the tenant's requested/default device, then checks readiness, SIM generation and policy. Use fair per-tenant scheduling, device concurrency=1, per-SIM limits, quotas and bounded offline queues. Lease expiry does not authorize another physical send; unresolved command state fences dispatch. Add queue-wait reason and expiry to API/dashboard. Support multiple customers now; sophisticated pooling and least-cost routing remain deferred.

Start with one broker and multiple API/worker processes as needed. Result ingestion can scale using qualified shared subscriptions or explicit partitions; ensure duplicate ingestion is harmless. PostgreSQL is authority for ownership and commands. Broker replication/sharding needs a later session/auth/availability design, not Kubernetes by default. Reconnects use DNS and backoff during maintenance. Operational objectives must distinguish API availability, broker availability and home-device availability.

Capacity is measured by concurrent sockets, TLS handshakes/s, messages/s, DB writes and queued backlog. Illustrative sizing, not a benchmark: 10,000 devices at one heartbeat/minute generate about 167 heartbeats/s before other traffic; a reconnect storm can be more expensive. Coalesce last-seen writes, jitter traffic and enforce broker connection/payload quotas. Load tests set the supported fleet size before marketing a limit.

## Firmware and repository plan

Retain packages/sms-core and tests unchanged. Use the existing firmware/esp32 ESP-IDF project and explicit, board-qualified flash layout. Keep cloud code in TypeScript. Shared schema fixtures and golden PDU/segmentation vectors cross the language boundary; do not assume native code imports the TS package. Firmware modules: provisioning/config, identity/TLS, MQTT, protocol validation, durable journal, AT state machine, SIM800 profiles, receive spool and diagnostics/watchdog. Abstract modem operations so model-specific commands, baud/pin setup, storage selection and delivery-report support are capability-driven and server-allowlisted, not guessed from a family name.

OTA remains unimplemented. Design signed manifests, authenticated download, anti-rollback policy and wired rescue before distributing unattended devices. Historical alternative research: ESP8266 Arduino supports signed updates, but physical serial reflashing remains possible; signed OTA is not equivalent to hardware-rooted secure boot. Test actual flash partition/update failure behavior before promising rollback. [ESP8266 OTA documentation](https://arduino-esp8266.readthedocs.io/en/latest/ota_updates/readme.html)

## Historical revision 2 sequence — superseded by current A–F gates

Use [firmware architecture](firmware-architecture.md) for all future implementation. The following table preserves assessment history only; its stage letters are not the current A–F phases.

| Stage | Work | Required evidence before moving on |
| --- | --- | --- |
| A — assessment (this change) | requirements, superseded decisions, protocol options and risks | documents consistent; existing tests unchanged/passing |
| B — hardware/TLS feasibility | exact board/SIM800 inventory, supply/UART, pinned toolchain, TLS + modem bench harness | verified peer authentication, worst-case heap margin (initial target >=8 KiB free and >=4 KiB largest block), no UART loss/watchdog reset in 1,000 reconnects; revise thresholds from measured allocator needs |
| C — protocol/simulator | bounded segment envelopes, ownership epochs, expiry/time bootstrap, journal model | cross-language vectors, malformed input rejection, duplicate/result-loss/power-cut cases |
| D — embedded persistence | flash journal and modem adapter, inbound storage handoff | power cuts at each write/submission/delete boundary; no second send after unknown; explicit capacity behavior |
| E — cloud fleet foundation | claim/auth/ACL, tenants, outbox, fair scheduler, monitoring | two tenants with multiple simulated devices cannot access/control each other; revoked active sessions disconnected |
| F — integrated pilot | home Wi-Fi + real modem/operator, dashboard and APIs | real send/inbox/Persian/multipart, public-IP/router/cloud resets, DNS change, 72-hour soak and measured power/heap |
| G — customer release | onboarding usability, security update/recovery, operator qualification and infrastructure | support matrix, signed release/recovery evidence, load limits, backup/restore and customer documentation |

This assessment originally authorized documentation only; subsequent ADR-015 authorized Phase A software preparation. Physical Phase A acceptance is still pending. Existing unit tests validate only the preserved planner; simulator tests cannot prove flash atomicity, RF behavior or TLS memory fit. Production go/no-go depends on B/F/G, especially viable 2G service and lifecycle support.

## Inputs needed later, without blocking this design

Exact existing ESP32 board/module and flash size; SIM800C carrier, breakout schematic and firmware; intended countries/operators; expected daily segment volume and offline duration; provisioning/manufacturing method; supported home-router/security modes. Domain, hosting, certificates and credentials are deliberately deferred and configurable. No purchase, deployment, live SMS or claim of hardware qualification is made here.
