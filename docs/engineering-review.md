# MsgFlow engineering review

> Revision 5 (2026-12-01): [device onboarding architecture](device-onboarding.md) now governs browser-based Wi-Fi setup, HTTPS/PKI feasibility, claim security, recovery/reset, LED/button behavior and D/E onboarding milestones. It is design-only and preserves revision 4 ESP32 + SIM800C/Phase A gates; conflicting earlier provisioning sketches are historical.

> Revision 4 (2026-11-30) supersedes conflicting hardware and sequencing statements below: the user selected the existing ESP32 + SIM800C, with ESP-IDF and gated Phases A-F. No C3/ESP8266 migration. See [current firmware architecture](firmware-architecture.md) and [hardware wiring/HIL specification](../hardware/prototype/esp32-sim800c.md). Phase A software preparation is authorized; physical acceptance remains pending. Earlier recommendations are preserved as history.

Date: 2026-11-30. Phase 0 design baseline; proposed features below are not implemented unless listed in README. Original requirements: [project brief](requirements.md).

> Current authority: [ADR-015/019](decisions/README.md) and [ESP32 firmware A–F roadmap](firmware-architecture.md). HCQ alternatives are unapproved research.

> **Revision status: historical baseline with active amendment.** The [revision 2 home-gateway assessment](home-gateway-architecture.md) and [requirements amendment](requirements-home-gateway.md) are authoritative for the customer-owned ESP32 + SIM800C deployment model. Sections 1–4 and 9–10 are extended to multiple home devices/tenants and ownership lifecycle. Hardware selection in 5–7, device runtime and MQTT entries in 8, transport profile in 11, Linux/SQLite agent in 12, and deployment/roadmap/hardware risks in 19–24 are superseded where they conflict. The architecture below is retained for decision history, not an instruction to build a Linux agent. Cloud stack, outbox, segmentation, conservative outcomes and tenant isolation remain applicable. No implementation changes accompany revision 2.

## 1. Product understanding

MsgFlow bridges authorized REST clients to physical SIM SMS through independently authenticated ESP32 + SIM800C home gateways. PostgreSQL owns business state; devices own modem execution. A browser dashboard exposes the same tenant-scoped application services. The first installation has one gateway, modem and SIM, but tenant identity and hardware-independent contracts exist from the beginning. An SMS is not delivered merely because a queue or broker acknowledged it.

## 2. Functional requirements

MVP: account/session authentication, organization membership, scoped API keys, device provisioning, send/read/cancel messages, inbox, encoding and segment accounting, persistent queue, single-device routing, MQTT TLS, device health, audit trail, and basic dashboard. Enforce destination policy, daily segment budget, per-SIM serialization and emergency stop before dispatch. Receive multipart SMS, correlate delivery reports where supported, and retain attempts separately from messages.

Follow-on: controlled bulk submission, scheduler UI, webhook administration, additional gateway routing, invitations, full administration and usage reporting. Password reset and verified email require an email service before public registration. Payment processing, OTA execution and advanced analytics are excluded from MVP.

## 3. Non-functional requirements

Initial engineering targets (not measured guarantees): 95th percentile acceptance latency under 500 ms at 10 requests/s excluding carrier work; one serialized modem operation at a time; no loss of committed API requests during Redis outage; no automatic retransmission after an ambiguous modem submission. Bound all network waits and payloads. Recover after process restart without losing execution evidence. Use bounded, measured flash retention and cloud-owned offline queues; storage exhaustion must stop accepting new work rather than discard unsynchronized results.

Require strict TypeScript, deterministic tests without hardware, structured redacted logs, accessible responsive UI, migrations and restore drills. Initial operational objectives: daily encrypted backups, RPO 24 hours and RTO 4 hours, subject to measured restore tests. Carrier delivery latency and delivery-report availability are outside service guarantees.

## 4. System architecture

```mermaid
flowchart LR
  Client[REST clients / dashboard] --> API[NestJS modular monolith]
  API --> DB[(PostgreSQL + transactional outbox)]
  DB --> Worker[Worker / outbox relay]
  Worker --> Redis[(Redis / BullMQ)]
  Redis --> Worker
  Worker --> Broker[Mosquitto TLS]
  Broker <--> Agent[ESP32 ESP-IDF firmware + bounded flash journal]
  Agent --> Adapter[Modem adapter]
  Adapter --> Modem[SIM800C over UART / SIM]
  Broker --> API
```

API and worker are separate processes sharing domain modules, not independent microservices. Message creation, quota reservation, idempotency record and outbox event commit in one database transaction. The relay retries publication; queue jobs only reference identifiers. Worker claims a database attempt before publishing. Result ingestion is transactional and deduplicated. Redis is acceleration, never the only copy of a send request.

## 5–7. Historical hardware comparison — unapproved alternatives

| Candidate | Benefits | Tradeoffs / required evidence |
| --- | --- | --- |
| Raspberry Pi 4 Model B, 2 GB | Linux ecosystem, USB/Ethernet, ample agent capacity | SD endurance, USB power budget, consumer enclosure; use high-endurance storage and watchdog |
| Raspberry Pi 5 | More compute headroom | Higher power/cooling budget without an MVP SMS benefit |
| Industrial Linux SBC | Industrial storage, power and lifecycle options | Vendor-specific support and price; evaluate for commercial rollout |
| Quectel EG25-G Mini PCIe on USB carrier | Manufacturer publishes band list, Linux serial support and AT interface documentation | Carrier must expose AT port, SIM and reset; firmware/operator SMS behavior still needs HIL |
| SIMCom SIM7600 regional variant on USB carrier | Broad ecosystem and alternative supplier | Exact suffix matters: do not transfer SIM7600 non-H specs to E-H/G-H; obtain exact hardware and AT manuals |

**Historical assistant recommendation, never approved:** Raspberry Pi 4, 2 GB, wired Ethernet initially, and EG25-G Mini PCIe on a documented powered USB carrier with SIM socket, LTE antennas and controllable reset. Use the Pi's official 5.1 V / 3 A supply and independently budget modem/carrier power; never feed bare-module VBAT from Pi GPIO. The historical alternative preferred USB over UART to avoid logic-level wiring and simplify port discovery. SIM7600 remains unapproved comparison research, not an automatic fallback.

The earlier claim that this was the selected prototype architecture was incorrect. These are comparison notes only; ESP32 + SIM800C is approved. The following acceptance considerations apply only if the user later approves evaluating this alternative. Country/operator, LTE SMS support (IMS or supported fallback), exact board revision, firmware, certifications and supply availability are procurement gates. No country is inferred from the computer timezone. The EG25-G specification lists LTE FDD B1/2/3/4/5/7/8/12/13/18/19/20/25/26/28; compare against the intended operator. Linux support in a vendor table is not proof that the selected OS/kernel/carrier combination works.

Power acceptance: obtain the selected carrier's input-voltage/current specification and module burst-current requirements; size the regulated supply and cable for worst-case transmission, then measure voltage droop and resets under weak signal. Exact peak current is intentionally unasserted until carrier selection. Pricing, stock, regional approvals and lifecycle commitments need supplier quotes; no unverified price is used in the decision. Do not fabricate a custom PCB in the prototype phase.

Hardware acceptance sequence: record SKU/firmware/kernel, USB enumeration and stable udev mapping; AT/ATI, SIM PIN state, registration, signal, operator and SMSC; test PDU transmit/receive, Persian/multipart and status reports on actual LTE service; remove SIM/antenna/network/USB, reboot during submission, and run a 72-hour soak with power monitoring. Never log SIM credentials or complete phone/message payloads in shared test reports.

Sources: [Pi power](https://www.raspberrypi.com/products/type-c-power-supply/), [Pi hardware](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html), [EG25-G specification](https://www.quectel.com/content/uploads/2024/03/Quectel_EG25-G_Mini_PCIe_LTE_Standard_Specification_V1.7-1-1.pdf), [EG25-G hardware guide](https://quectel.com/content/uploads/2024/04/Quectel_EG25-G_Hardware_Design_V1.5.pdf), [SIMCom series](https://www.simcom.com/product/SIM7600.html). Hardware claims remain limited to the cited variant.

## 8. Software stack validation

| Layer | Baseline decision | Compatibility / release gate |
| --- | --- | --- |
| Runtime | Node 24 LTS deployment target; existing Node 22.21 only for local foundation | Install current security patch before network deployment |
| Language | TypeScript, strict ESM | Pin compiler and lock dependencies; no unbounded latest installs |
| Backend | NestJS modular monolith | Current v12 generator needs newer Node than installed; do not run it here yet |
| Database | PostgreSQL 17, Prisma | Prefer mature Prisma 7 line initially; validate selected patch, adapter and migrations before adoption |
| Queue | BullMQ 5 + Redis 7.4 | BullMQ documents Redis >=6.2; test locks/restarts and licensing before commercial distribution |
| Broker | Mosquitto candidate, MQTT 3.1.1 over TLS | Client certificates, deny-by-default ACL, persistent broker storage |
| Dashboard | Next.js 16, React matching its peer range, Tailwind 4, TanStack Query 5 | Install patched compatible releases and verify peer dependencies when phase begins |
| Device firmware | C/C++ ESP-IDF on existing ESP32; SIM800C UART | Phase A physical validation, then gated B–F; bounded journal planned |
| Infrastructure | Docker Compose, Linux, Nginx | Pin immutable image digests after integration validation |

These are selected release lines, not an installed or audited dependency matrix. Exact third-party patches remain a software-foundation gate; official live docs already describe newer Nest/Prisma majors, so blind generator defaults would change the baseline. Local tests can run without third-party dependencies using Node's TypeScript stripping, which does not typecheck.

Sources: [Node lifecycle](https://github.com/nodejs/Release), [Nest migration requirements](https://docs.nestjs.com/migration-guide), [Prisma requirements](https://docs.prisma.io/docs/orm/reference/system-requirements), [Next installation](https://nextjs.org/docs/app/getting-started/installation), [BullMQ Redis compatibility](https://docs.bullmq.io/guide/redis-tm-compatibility/), [BullMQ idempotence](https://docs.bullmq.io/patterns/idempotent-jobs). These establish compatibility constraints, not tested application compatibility.

## 9. Repository structure

Create directories only when they contain real work. Target: apps/backend, apps/worker, apps/dashboard, firmware/esp32; packages/protocol and packages/sms-core; infrastructure/docker and infrastructure/mqtt; hardware/prototype; docs and tests. Avoid a generic utils package. Backend domain modules remain within backend until a concrete worker import warrants extraction. Shared protocol has no Nest/Prisma dependency.

## 10. Database architecture

UUID primary keys and UTC timestamps. Organization-owned tables carry organization_id NOT NULL. Use composite unique (organization_id,id) and composite foreign keys to prevent cross-tenant device/SIM/message links. Tenant comes from authenticated membership/API key, never an untrusted request field. Enforce scoped repositories plus PostgreSQL RLS as defense in depth; worker roles must use explicit tenant context. Verify RLS with a non-owner, non-BYPASSRLS runtime role and transaction-local settings under pooling.

| Entity | Essential fields and constraints |
| --- | --- |
| User / Organization / Membership | normalized unique email, password hash; membership unique(org,user), explicit role |
| Session / APIKey | hashed token, expiry, revocation, scopes, last-used; unique key prefix; secrets returned once |
| Device / DeviceCredential | organization, label, identity, state, last_seen; certificate fingerprint unique, revoked_at |
| Modem / SIM | device relationship, adapter, firmware; encrypted identifiers, SIM assignment history |
| Message | direction, destination/source ciphertext, body ciphertext, encoding, segment count, state, expiry, org, SIM/device |
| MessageSegment / Attempt | ordinal unique per message; attempt number unique; command, modem ref, started/finished, failure class |
| Command / Result | immutable command ID, payload hash, expiry; unique result event ID, evidence and timestamps |
| DeliveryReport | SIM, modem ref, recipient hash, report timestamp, raw evidence protected; ambiguity retained |
| Idempotency / Outbox | unique(org,key), canonical request hash; event ID unique, lease and publish state |
| Usage / Quota | unique source event + metric; atomic reserved/consumed segment counts per org/SIM/day |
| Webhook / WebhookDelivery | encrypted secret, subscriptions; unique(endpoint,event), attempt history |
| Audit / DeviceEvent | actor, action, entity ID, redacted metadata; append-only access |

Indexes: messages(org,created_at,id), messages(org,status,expires_at), inbox(org,direction,created_at,id), devices(org,last_seen), outbox(state,next_attempt_at), attempts(command_id), usage(org,period). Keyset pagination; no unbounded list queries. Partial uniqueness for active assignments where appropriate.

Migrations are reviewed SQL generated from Prisma, applied once by a release job. Expand/contract schema changes; no automatic destructive sync. Encrypted backups and restore drills precede production. Initial retention proposal: body/phone content 30 days, delivery events 90 days, operational logs 14 days, audit 180 days; validate contractual/legal needs before deployment. Dedup tombstones must outlive command expiry, broker replay window and API idempotency retention (initially 7 days). Purging body data must not erase replay protection. Financial tables are deferred; usage ledger is append-only and correction-based.

## 11. Historical MQTT draft — superseded transport limits

Use the home-gateway architecture and current ESP32 firmware contract for implementation: MQTT 3.1.1 over TLS, 2 KiB complete packets, one segment per command, clean sessions and cloud-owned backlog. The older limits below are retained draft history only.

Root `msgflow/v1/devices/{deviceId}`; device IDs are lowercase UUIDs provisioned by server. Broker certificate identity binds exactly one device; payload identity must match the authenticated topic. TLS >=1.2, server-name verification, device client certificates, revocation and renewal. Server identity uses separate explicit ACL rules. No client-controlled organization in topic authorization.

| Suffix | Publisher | QoS | Retained |
| --- | --- | --- | --- |
| commands | server | 1 | never |
| results | device | 1 | never |
| acknowledgements | server | 1 | never |
| incoming | device | 1 | never |
| events | device | 1 | never |
| status | device (including last will) | 1 | yes |
| telemetry | device | 0 | no |

Command envelope: protocolVersion=1, commandId UUID, deviceId UUID, messageId UUID for sms.send, type, issuedAt/expiresAt UTC RFC3339, payload. Initial command is sms.send with destination E.164 and nonempty body (maximum 10 segments). Maximum encoded packet 32 KiB; maximum command TTL 5 minutes, tolerated future clock skew 30 seconds. Unsynchronized device clocks fail closed for sends. Reject unknown version/type/fields and expired, malformed or wrong-device commands before touching hardware. MQTT message expiry supplements, never replaces, application expiry checks.

Result envelope: protocolVersion, eventId, commandId, deviceId, messageId, occurredAt, status, segment results and optional sanitized error {code,class}. Status is execution evidence, not an MQTT acknowledgement. Incoming envelope: eventId, deviceId, modemId, simId, receivedAt, origin, PDU/decoded payload, encoding, concatenation metadata. Do not deduplicate solely by body/sender/time: legitimate identical SMS exist. Persist modem storage/receive evidence and agent-generated event ID before deleting modem storage; server acknowledges only after database commit.

Heartbeat every 30 seconds, offline after 90 seconds without fresh heartbeat. Retained status includes bootId and timestamp; stale retained online cannot override freshness checks. Last will reports offline. Persistent client ID, bounded session expiry (24h), reconnect exponential jitter 1–60 seconds. QoS 1 duplicates are expected. Device persists results until application acknowledgement; identical event replay is harmless. Dedup command ID plus canonical payload hash, and message/segment identity prevents reissuing the same segment under a fresh command ID. Replay with changed payload is a security error.

Source: [Mosquitto certificate identity and ACL configuration](https://www.mosquitto.org/man/mosquitto-conf-5.html). Broker acknowledgement never establishes cellular submission.

## 12. Device agent architecture

Modules: validated configuration, certificate identity, MQTT transport, durable journal, command validator, executor, modem adapter, receive assembler, telemetry and supervisor. Modem interface exposes probe, SIM/registration/signal state, submit segment, receive events and delivery reports. Real serial adapter owns one AT command queue and separates asynchronous URCs from command responses; AT+CMGS prompt/body/terminator is a state machine, not line-based guessing.

Persist intent and submission boundary with a qualified bounded flash journal before the irreversible modem write. On crash after this boundary, mark unknown and never automatically resend. Store all segment outcomes: a multipart SMS can be partially submitted. Journal errors disable sending. Restart replays stored results; same ID with changed content is rejected. Exact-once cellular transmission cannot be guaranteed across modem/power failure.

Recover transport separately from modem: reconnect jitter, at most three modem recovery actions in 15 minutes, then quarantine and alert. Use the confirmed ESP32 board profile and ESP-IDF UART adapter; firmware watchdog and bounded task recovery replace Linux udev/systemd. Signed OTA manifest and rollback are future interfaces only. SIM PIN is a secret and retries must not exhaust PIN attempts.

## 13. Backend modules and message lifecycle

Identity (users/sessions), Tenancy (org/membership/permissions), Keys, Devices, SIM inventory, Messaging, Usage/policy, Queue/outbox, Gateway routing, MQTT ingestion, Webhooks, Audit and Health. Administration calls explicit privileged services; no implicit tenant bypass. Worker reuses messaging policy and repository modules.

Lifecycle: accepted (DB committed), queued (eligible), processing (attempt leased), dispatched (published, execution unconfirmed), modem_accepted (adapter evidence before final submit response, only if available), sent (successful final modem submission response), delivered (correlated reliable positive delivery evidence), failed (definitive failure), expired/cancelled (only known unsubmitted), unknown (submission may have happened). Not every modem exposes modem_accepted. Delivery report failure after sent is retained as delivery failure evidence. Late valid results can resolve unknown; duplicate/out-of-order events cannot regress established evidence. Whole-message delivered requires all segments delivered.

Retries: known pre-submission temporary errors use jittered backoff capped at three attempts and message expiry. Permanent errors fail immediately. Post-submission timeout, crash or uncorrelated result becomes unknown without automatic failover. Cancel succeeds only by transactional state change before dispatch ownership; otherwise 409. Expiry blocks new transmission, not ingestion of late evidence. Per-SIM locks need fencing; a lost server lease cannot authorize a second command while the original remains unresolved. Emergency stop is checked both at acceptance and immediately before dispatch.

## 14. API specification baseline

All endpoints below are planned, base `/api/v1`. Bearer API keys with scopes or secure browser sessions. Error `{error:{code,message,requestId,details?}}`; omit internal exceptions. List `{data:[],nextCursor:null|string}` with limit 1–100 (default 25), stable cursor and allowlisted sort/filter fields.

| Method/path | Scope / semantics |
| --- | --- |
| POST /sms/send | sms:send, required Idempotency-Key, 202 resource |
| POST /sms/bulk | sms:send + bulk permission; deferred, bounded batch and per-item identity |
| GET /sms; GET /sms/{id} | sms:read, outbound summaries/detail including attempts |
| POST /sms/{id}/cancel | sms:cancel, 200 cancellation or 409 already dispatching |
| GET /sms/inbox; GET /sms/inbox/{id} | sms:read; register static route before parameter route |
| GET /devices; /devices/{id}; /devices/{id}/health; /devices/{id}/events | devices:read |
| GET /sims; /sims/{id}; /sims/{id}/usage | sims:read |
| GET /api-keys; POST /api-keys; DELETE /api-keys/{id} | keys:manage; cannot delegate scopes actor lacks |
| GET /webhooks; POST /webhooks; PATCH /webhooks/{id}; DELETE /webhooks/{id} | webhooks:manage; controlled egress |

Send body `{to:"+358401234567",body:"Hello",deviceId?:UUID,expiresAt?:UTC}`. Organization derived server-side. Return `{data:{id,status:"accepted",encoding,segments,createdAt}}`. Never return sent synchronously just because request was accepted. E.164 syntax does not prove assignment or consent. Default expiration 5 minutes; no scheduling until scheduler supports it. Same idempotency key + same canonical request returns same resource; changed content returns 409. Serialize concurrent reservations with DB unique constraints. Quota includes all segments atomically; reject before queuing when insufficient. Refund only known unsubmitted reservations.

Errors: 400 malformed/unknown fields, 401 invalid credentials, 403 denied scope, 404 missing or other-tenant resource, 409 conflict, 422 unsupported encoding/destination policy, 429 limits with Retry-After, 503 unavailable durable acceptance. Initial limits proposed: 60 requests/min/key and 1 segment/second/SIM, configurable per operator; not a claim of permitted operator volume. An initial schema will be published as OpenAPI during backend implementation and checked against handlers in CI.

Webhooks: transactional outbox events sms.queued/processing/sent/delivered/failed/received, device.online/offline/status_changed and sim.status_changed. Sign timestamp + '.' + exact bytes with HMAC-SHA256, event ID and key version headers. Consumer checks signature in constant time, timestamp tolerance and event dedup. Initial 8 retries with capped exponential backoff over 24h, 5s HTTP timeout, bounded response size, no redirects. Require HTTPS, reject loopback/private/link-local/metadata IPs for every resolved destination and connection, use egress isolation against DNS rebinding. Secrets encrypted and rotated; at-least-once delivery is explicit.

## 15. Dashboard structure

App shell with organization switcher, sidebar, theme toggle and responsive navigation. MVP overview, outgoing/incoming message tables, message detail/timeline, devices and health, SIM state/usage, API keys and profile/security settings. Subsequent webhook logs and platform administration use explicit backend permissions. Views have pagination, empty/loading/error states, keyboard navigation and visible focus. Mask numbers by default; reveal requires permission. Key secret appears once with a copy action. WCAG AA contrast target; Persian message content uses direction auto without changing identifier layout. Metrics distinguish submitted from confirmed delivered and show unknown outcomes prominently.

## 16–17. Security architecture and threat model

Assets: SIM access and cost, message content, recipient numbers, account/key credentials, device identity, queue integrity, tenant data. Trust boundaries: public HTTP, browser/session, broker/device, modem/operator, databases, webhook egress, administrator plane.

| Threat / scenario | Mitigation / verification |
| --- | --- |
| Tenant reads another org's messages | scoped auth context + composite FKs + RLS; cross-tenant tests for every endpoint |
| Stolen key generates chargeable traffic | high-entropy keys hashed with HMAC pepper, scopes, expiry/revocation, quotas, allowlists, emergency stop |
| Compromised device controls another device | unique mTLS identity + exact topic ACL; negative broker integration tests |
| Replay or duplicate dispatch | expiry, durable command/segment dedup and payload hashes; crash tests |
| Power loss after modem submission | unknown outcome and no automatic resend; fault injection |
| Webhook SSRF / credential leakage | egress policy, destination validation, no redirects, encrypted secret, redacted logs |
| Browser XSS/CSRF/session theft | CSP, escaped content, HttpOnly Secure SameSite cookies, CSRF protection, rotation and idle expiry |
| Credential stuffing | Argon2id passwords, per-account/IP throttles, generic login errors, MFA for privileged production roles |
| Malicious oversized payload / backlog | bounded payloads, rate limits, durable quota reservations, queue caps |
| Physical SIM/device theft | locked enclosure, revocable certificate, minimal local retention; physical attacker remains material risk |
| Supply-chain or malicious update | lockfiles, dependency review, image scanning, signed releases; no unattended OTA |

TLS at proxy and broker; DB/Redis private networks and distinct least-privilege users. No default passwords, public admin ports or secrets committed. Server-generated request IDs and structured logs exclude bodies, credentials and full numbers. Audit key creation/revocation, authorization changes, dispatch/cancel and privileged access. Encryption keys live outside the database and backups. Operator terms/consent and deployment-specific legal review are a launch gate, not inferred legal compliance.

## 18. Testing strategy

Unit: GSM alphabet/extension cost, UCS-2/Persian/mixed text, exact multipart boundaries, invalid Unicode, state transitions, permission matrix, TTL, retry classification, routing eligibility and key hashing. Property tests later cover segmentation reconstruction and immutable result replay.

Integration (real container services): migrations and tenant RLS, concurrent idempotency/quota reservation, Redis restart/lock loss, broker mTLS/ACL and duplicate delivery, DB outbox recovery, webhook signatures/SSRF policies. E2E: authenticated API → DB/outbox → BullMQ → MQTT → mock agent/modem → persisted result → API/dashboard; incoming path likewise. Inject process termination at every durable/submission boundary and verify no second physical submit. HIL adds real SIM, registration, SMS and power tests. Mock success never proves hardware or operator compatibility.

CI gates: reproducible install, typecheck, lint, unit tests, build, integration suite, dependency/secret scanning. Standard tests cannot require physical hardware. Current environment lacks Docker, so service integration cannot yet be verified.

## 19. Deployment architecture

Development Compose will include backend, worker, dashboard, PostgreSQL, Redis and Mosquitto, private network and persistent volumes. Bind local developer entry points to loopback; broker TLS remains mandatory for integrated device tests. Staging uses distinct certificates, data and domain. Cloud hosting proposal (not device hardware): initially one Linux host with Nginx HTTPS, firewall exposing only 443 and MQTT TLS 8883; SSH restricted to management network. Compose restart policies, healthchecks, non-root apps and resource limits. Database/Redis have no public published ports.

Release flow: CI artifact → staging migration/tests → backup → reviewed production migration → rollout → readiness verification; application rollback only if schema remains compatible. Document restore commands and measure restore time. Monitor queue age, unknown outcomes, modem recovery count, last heartbeat, DB/Redis health, outbox lag, certificate expiry and disk space. Distinguish liveness from dependency readiness. No production configuration is claimed deployed.

## 20–21. Historical Phase 0 roadmap — superseded

The table below records the original planning sequence, not authorization to proceed. Active hardware and firmware work follows [ESP32 + SIM800C Phases A–F](firmware-architecture.md). Phase A physical acceptance remains pending.

| Phase | Dependencies | Deliverable / acceptance |
| --- | --- | --- |
| 0 | empty repo inspection + research | this review, decisions, risk register and open questions |
| 1 | operator/country, hardware and budget | documented real send/receive + registration + power/soak evidence |
| 2 foundation | phase 0; can proceed without hardware | shared SMS policy, protocol validation, durable agent journal and mock modem with restart tests |
| 3 backend | locked toolchain + Docker/services | tenant schema, auth, atomic outbox/quota/idempotency and worker |
| 4 API | core services | scoped send/inbox/devices/keys, OpenAPI, abuse controls; webhook follow-on |
| 5 dashboard | working authenticated API | login/key creation/send/status/inbox and accessible failure states |
| 6 integration | software + physical prototype | fault-injected full loop and HIL; unknown never auto-resends |
| 7 production | security/restore/load/operator review | TLS deployment, restore evidence, monitoring and runbooks |
| 8 expansion | verified MVP | multi-gateway/modem, plans/usage, SDKs, advanced routing and signed OTA |

MVP completion requires all 26 acceptance points in the project brief, including actual modem/SIM registration, real send/receive, dashboard login/key creation and critical failure tests. Completing a simulator or these documents is not MVP completion. The historical phase numbers do not bypass the active A–F gates.

## 22–23. Risks, mitigations and open questions

Blocking hardware procurement: deployment country/operator and permitted plan; exact existing ESP32/SIM800C board and power inventory; budget and supplier region. Blocking production: deployment host/domain, secret custody, email service, retention/legal requirements and operator approval. These do not block pure software foundations.

Highest engineering risks: SIM800C 2G availability/lifetime (operator HIL); ambiguous submission (durable journal/no retry); power instability (measured power budget); multipart partial delivery (segment-level evidence); tenant isolation (DB + API tests); service outages (outbox/replay); outdated local runtime (patch before network deployment). No invented certification, price, delivery success or throughput measurement is accepted as evidence.

Pending product inputs: allowed recipient countries, expected daily segment volume, destination consent workflow and retention preference. Conservative defaults are deny-unconfigured destinations, bulk disabled, one SIM worker and 10 segments/message. Credentials, purchases and live SMS sending require concrete operator/device configuration and user authorization.

## 24. Architecture decisions

See [ADR register](decisions/README.md). Accepted: modular monolith; PostgreSQL source of truth with outbox; mTLS MQTT and durable device dedup; conservative unknown status; explicit GSM-7/UCS-2 policy; SIM800C UART modem abstraction. Conditional: exact hardware SKU/operator and third-party patch matrix. Deferred: billing, OTA implementation, multi-region and complex routing.
