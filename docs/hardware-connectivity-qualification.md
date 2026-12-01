# Hardware and Connectivity Qualification (HCQ)

> Revision 5 (2026-12-01): [device onboarding architecture](device-onboarding.md) now governs browser-based Wi-Fi setup, HTTPS/PKI feasibility, claim security, recovery/reset, LED/button behavior and D/E onboarding milestones. It is design-only and preserves revision 4 ESP32 + SIM800C/Phase A gates; conflicting earlier provisioning sketches are historical.

> Revision 4 (2026-11-30) supersedes conflicting hardware and sequencing statements below: the user selected the existing ESP32 + SIM800C, with ESP-IDF and gated Phases A-F. No C3/ESP8266 migration. See [current firmware architecture](firmware-architecture.md) and [hardware wiring/HIL specification](../hardware/prototype/esp32-sim800c.md). Phase A software preparation is authorized; physical acceptance remains pending. Earlier recommendations are preserved as history.

Revision 3 — 2026-11-30. **Desk assessment complete; bench qualification not started.** No firmware, infrastructure, purchases or network hardware tests are included in this revision. This document records historical research for revisions 1–2; ADR-015/019 now govern hardware and sequencing, while preserving their history and the completed SMS planner.

**User-reported evidence, 2026-11-30:** the user personally tested a SIM800 module and reports that it works successfully with the local mobile network. This is positive evidence for continuing the existing local SIM800 prototype. Country/operator, exact module/firmware, SIM plan, test date, send/receive/encoding coverage and delivery reports were not specified. Do not relabel the tested module as SIM800C, infer a country, or claim the engineering team reproduced the test. Formal HCQ evidence and network-lifetime checks remain pending.

## Approved direction and historical alternatives

**Approved hardware (2026-12-01): existing ESP32 + SIM800C, ESP-IDF, home Wi-Fi uplink and outbound MQTT over TLS. No different MCU, Linux SBC or modem may be adopted without explicit user approval.** The following C3/LTE proposal was assistant research, not user approval. Its cost and chip-specific figures must not be presented as measurements or a BOM for the existing ESP32 prototype.

Historical, unapproved recommendation: **ESP32-C3**, using a currently supported certified module with at least 4 MiB flash; prefer an 8 MiB ordering option if the measured dual-image/diagnostic layout needs it. Use ESP-IDF C/C++ and ESP-MQTT with pinned, supported versions selected during the later implementation gate. Identify the existing ESP32 board before final wiring or flashing; this does not authorize selecting a replacement.

For a **GSM-only laboratory prototype**, retain **SIM800C** as the documented reference variant, conditional on actual local 2G service. Historical production alternative, requiring explicit approval before adoption: **SIMCom A7672 LTE Cat-1 family**, choosing the regional suffix only after country/operator inputs. A7672E is an EMEA candidate, not a worldwide recommendation. LTE SMS behavior must be proven with 2G fallback disabled; an LTE data connection alone is not evidence that SMS works without 2G. No modem is production-approved yet.

Keep outbound Wi-Fi → DNS → MQTT/TLS with unique device certificates, cloud-owned queues, durable local execution records and conservative unknown outcomes. No customer static IP, port forwarding or inbound cloud connection is required. Final domain, endpoint ports and hosting remain configuration.

## MCU comparison matrix

Numbers refer to the named chip/module, not application free heap or complete board power. ESP32 is a family: classic ESP32 and ESP32-C3 are compared separately.

| Criterion | ESP8266EX / ESP-WROOM-02 profile | Classic ESP32 / WROOM-32E | ESP32-C3 module — unapproved alternative |
| --- | --- | --- | --- |
| CPU | Single Xtensa L106, up to 160 MHz [S1] | Dual Xtensa LX6, up to 240 MHz [S3] | Single RISC-V, up to 160 MHz [S2] |
| RAM | Vendor documents roughly 50 kB heap+data available in connected-station setup; not total SRAM [S1] | 520 kB SRAM total; SDK/tasks reduce usable space [S3] | 400 kB SRAM total, including 16 kB cache; not 400 kB free heap [S2] |
| Flash | External/module-dependent; exact fitted capacity must be inventoried | WROOM-32E offers 4/8/16 MB variants [S3] | Exact module suffix controls capacity; minimum 4 MiB design gate, 8 preferred if layout requires |
| Wi-Fi / setup | 2.4 GHz; no BLE | 2.4 GHz + Bluetooth/BLE [S3] | 2.4 GHz + BLE; enough for this gateway [S2] |
| TLS | Possible but tightly constrained; BearSSL roughly 6 kB stack + 22 kB connection buffers [S4] | ESP-IDF TLS and more headroom; unnecessary dual-core capacity for initial scope | ESP-IDF TLS, hardware security primitives and sufficient design headroom to qualify mTLS |
| MQTT | Requires carefully bounded client and proven outbound QoS support | ESP-MQTT candidate | ESP-MQTT; retain 2 KiB packet/one-command limits for interoperability |
| Security / update | Limited assurance against physical reflashing; more constrained recovery | Secure boot/flash encryption depend on exact silicon and configuration | Secure boot and flash encryption capability; enable through a qualified provisioning process [S2] |
| Power | Always-connected Wi-Fi costs far more than sleep figures; benchmark complete assembly | More compute available; no assumption that peak/average exceeds C3 in every workload | Datasheet examples: RX 84 mA, TX peak 335 mA at specified RF mode; deep sleep 5 µA [S2] |
| Module cost evidence | Older does not guarantee cheaper; distributor price/stock not reliably retrieved | Manufacturer sample reference $2.50 [S8] | Manufacturer sample reference $1.90, not a delivered quote [S7] |
| Lifecycle | NRND; series commitment 15 years from Jan 2014 [S1,S5] | Series commitment 15 years from Jan 2016 [S5] | C3 series commitment 12 years from Jan 2021 [S5]; some individual variants are EOL/NRND [S2] |
| Current disposition | Future comparison only | Existing ESP32 is approved; exact module still unknown | Unapproved research only |

Longevity arithmetic corresponds approximately to 2029/2031/2033 anniversaries, **not guaranteed SKU stock, security support or service life from purchase**. Obtain supplier PCN/EOL terms for the exact module. In particular, do not buy ESP32-C3FN4 merely because “C3” is recommended: the current datasheet marks that chip variant EOL. The precise module BOM and internal chip must be verified.

Power policy: mains-powered, continuously reachable gateway. Deep sleep disconnects the cloud link and is not the normal operating mode. Budget MCU Wi-Fi peaks independently from modem bursts, regulator efficiency, indicator LEDs and antenna conditions. Do not rank board energy from incomparable datasheet modes. Measure wall power at idle, registered receive, TLS reconnect and SMS transmission; no battery-life or wattage claim is made before measurement.

## Cellular compatibility and 2G lifetime

Target countries/operators have not been named; the user's SIM800 local-network success is recorded above. The examples below are **risk evidence, not the chosen launch markets**. Recheck operator announcements before purchase and each product release. MVNO/roaming behavior, supported SIM plans and device restrictions can differ from the host network.

| Network example | Published position checked 2026-11-30 | SIM800 implication |
| --- | --- | --- |
| Mainland Finland | Maintenance obligation ends at end of 2029; closure requires advance notification [S10] | Does not mean a guaranteed closure date or a lifetime for a new product |
| Deutsche Telekom, Germany | Planned 2G shutdown June 30, 2028 [S11] | Poor basis for a long-lived 2G-only product |
| UK networks | Ofcom reports announced phase-outs, including Vodafone 2G in spring 2030; Three has no 2G [S12] | Evaluate each operator; “UK compatible” is insufficient |
| Telstra, Australia | GSM/2G closed December 1, 2016, with the source noting the historical Christmas Island exception [S13] | Mainland Telstra is not a SIM800 target |
| User's local network | User reports SIM800 works; operator and test scope unspecified | Positive prototype evidence; formal coverage/lifetime qualification pending |

SIM800C's published GSM bands are 850/900/1800/1900 MHz with SMS text and PDU modes [S9]. Matching bands is necessary but not sufficient: verify service availability at the home address, indoor antenna performance, SIM activation/PIN/SMSC, incoming and outgoing SMS, operator plan permission, firmware revision and delivery reports. A SIM marketed as 4G/5G does not automatically guarantee 2G access. Wi-Fi internet cannot replace a missing 2G SMS network.

| Modem option | Benefit | Qualification burden | Recommendation |
| --- | --- | --- | --- |
| SIM800C | Documented GSM SMS, simple UART reference | 2G lifespan, modem supply bursts, variant/firmware differences | Approved initial prototype; market lifetime remains a release gate |
| A7672 regional LTE Cat-1 | Migration path away from 2G-only product; regional bands [S14] | Exact suffix, firmware, AT/PDU support, IMS or other operator SMS transport, certification and power | Unapproved production research |
| Existing SIM7600/EG25-G candidates | Earlier documented alternatives retained | Cost, carrier board and regional/operator validation | Unapproved alternatives; no automatic fallback |

Do not call LTE Cat-1 “GSM-only,” equate VoLTE with verified SMS, or substitute LTE-M/NB-IoT without checking SMS support. For A7672, obtain exact AT/SMS/IMS application notes and run a true LTE-only test. SIMCom's family page has regional/optional bands and is not a guarantee of a particular firmware's SMS behavior [S14]. No manufacturer lifecycle commitment or firm price was verified for the chosen cellular SKU; request both in the RFQ.

## MQTT/TLS feasibility and memory qualification

**Assessment:** ESP32-C3 is a credible mTLS target based on available RAM/security and ESP-IDF transport support; this is not a measured MsgFlow result. ESP-TLS supports CA verification and client certificate/key configuration; ESP-MQTT is available as a separate component in current IDF releases [S15,S16]. Pin compatible versions rather than copying a generator's latest defaults.

Use TLS 1.2 minimum with server hostname/SAN, chain and validity verification and a unique client certificate. SNI must match the configured broker hostname. Reject wrong CA/name, expired/not-yet-valid certificate, revoked device identity and unsupported algorithms. Do not disable verification for memory savings. MQTT ACL binds authenticated identity to one device; certificate validation alone does not implement topic authorization. Server revocation must disconnect established sessions as well as reject new connections.

Initial **engineering budgets, not measured library consumption**:

| Allocation area | Planning allowance | Gate |
| --- | --- | --- |
| Wi-Fi/RTOS/tasks/base services | 100–150 KiB | Measure from actual image, including reserved/internal memory |
| One TLS session and handshake transient | 60–100 KiB | Measure maximum chain/cipher and first-connect peak |
| Protocol/UART/journal working buffers | 24–40 KiB | Fixed bounds; 2 KiB packet includes envelope/topic overhead |
| Free internal heap reserve at stress peak | At least 40 KiB; largest free block at least 16 KiB | Increase if observed maximum allocation requires more |

Do not sum these against nominal SRAM and declare success; capture linker map, task stack high-water marks, current/minimum heap and largest block. No PSRAM dependency for essential execution. Avoid parallel MQTT and HTTPS OTA handshakes initially: pause admission, reconcile work, stop MQTT, download OTA, then reconnect. Do not reduce TLS RX records below what peers negotiate/support. Bound certificate chain size at the controlled broker, and test CA rollover with both trust anchors installed.

Time bootstrap is a security dependency. Proposed qualification design: provision a bootstrap verification public key, generate a fresh nonce, fetch a signed time response bound to that nonce/device, verify it and enforce a persisted monotonic time floor before normal certificate validation and command execution. Use a reviewed signature implementation, not a new cryptographic protocol implementation. If it fails/unavailable, fail closed for sends. Ordinary SNTP may assist the clock but is not sole authority to accept replayed commands. Test expired credentials after long offline periods and an explicit authenticated recovery path.

## Reconnection and interruption recovery

Retain the revision-2 cloud queue and clean-session profile. Device connects outbound, subscribes, replays pending results, reconciles command IDs/ownership generation, then advertises readiness. No retained send commands. Delivery is at least once with application deduplication; physical SMS is not exactly once.

Use independent Wi-Fi, DNS/TLS/MQTT and modem state machines. DHCP/public-IP changes require reconnect and DNS resolution, not customer action. Proposed full-jitter backoff 1 s to 5 min; reset after a stable connection, not every brief success. Authentication failures enter a distinct credential-repair state. Keepalive 60 s, heartbeat 60 s with jitter, offline threshold 180 s. Socket/connect waits are bounded; application progress feeds watchdogs.

Preserve write-ahead execution records across reset. If power or internet fails after modem submission begins, store/reconcile outcome or mark unknown; never issue a fresh command merely because the result is missing. Local queue saturation stops new sends. SIM/modem resets are bounded and do not erase evidence. Modem/SIM assignment changes fence old commands. Reconnection restores reachability only when the network is available; it cannot guarantee immediate reachability through every router/firewall.

Acceptance: 1,000 mixed interruptions (AP reboot, invalid password, DHCP change, WAN outage, DNS failure/change, broker restart, NAT idle expiry), no duplicate submission, heap leak, unbounded resets or lost committed evidence. After connectivity returns, target p95 ready within 30 s when an immediate network-change event is available; long-outage backoff cases must recover within the configured 5-minute cap plus handshake/reconciliation time. Record distributions rather than hide slow cases. Include CGNAT and at least three home-router models.

## OTA, rollback and recovery design

Use HTTPS to download signed application images to the inactive OTA slot; two application slots plus OTA metadata and separately protected journal/config partitions. A 4 MiB module must pass the real image-size/layout gate; if two images and reserves do not fit, select a verified 8 MiB SKU before board freeze. Do not assume a separate factory image also fits.

ESP-IDF supports pending verification and application-triggered validity/rollback; anti-rollback restricts which older security versions remain bootable [S17]. Proposed policy: new image performs bounded local self-tests (journal schema, identity, modem interface, watchdog) and validates connectivity when available. An unrelated internet outage must not permanently brick the unit. Unconfirmed/crashing image reverts to the last valid, still-permitted slot. Both versions must read the execution journal; defer destructive data migrations until rollback is no longer needed.

Release signing keys are separate from device identity keys, held off devices with controlled signing access. Enable secure boot and flash encryption only after verifying recovery/provisioning on sacrificial units. Anti-rollback security version advances only for deliberate security releases after validating the recovery image; eFuse changes can be irreversible and can make older rollback slots unusable. No eFuses are changed in this task.

Canary rollout, pause controls, version telemetry and download hash/size limits precede fleet rollout. Resume/restart interrupted downloads safely; never modify the currently running app slot or erase the SMS journal. Modem firmware updates use a separate vendor-qualified maintenance procedure, not the MCU OTA image. Recovery plan must work with the final debug/UART restrictions: signed recovery path where supported, otherwise controlled return/service replacement. Do not promise unrestricted serial rescue after security lockdown. Test power cuts during download, image switch, first boot and journal migration.

## Secure provisioning and ownership claim

Manufacturing identity and customer ownership are distinct. Provision each device with a random identity and unique key/certificate (prefer device-generated key and controlled CSR enrollment); record serial, hardware revision and certificate fingerprint. Never publish Wi-Fi passwords, private keys or claim codes in logs or test artifacts. Evaluate the identified ESP32 variant’s key-protection facilities; flash encryption mitigates extraction but is not a tamper-proof guarantee.

For initial customer setup, use a short physical-button window with an authenticated local provisioning channel. ESP-IDF Security 2 offers SRP6a plus AES-GCM [S18]; qualify its client UX over BLE or SoftAP. Unique proof-of-possession secret, separate from ownership claim token, protects Wi-Fi configuration. BLE/native companion requirements versus browser/SoftAP usability must be resolved before choosing final setup UI; no mobile app is implicitly added to MVP. Disable provisioning after timeout/success.

Customer signs into cloud, redeems one-use high-entropy claim code, and confirms a challenge on the physical device. Cloud atomically assigns an unclaimed device to that organization; device cannot set its tenant. Operational certificate/ACL activates only after binding. Concurrent claims, replay, stolen-label claims, reset/reclaim and transfer require negative tests. Hash claim secrets server-side, expire them, and rate-limit redemption. Revocation invalidates sessions and sends; ownership transfer increments generation, reconciles pending work and prevents old-owner data exposure. Factory reset resets local Wi-Fi/setup state but does not bypass ownership.

## Cost estimate and production considerations

Currency: USD; planning date 2026-11-30. **Ranges below are engineering allowances, not supplier quotes.** Assume 100–1,000-unit small production using certified MCU modules, custom carrier PCB and standard enclosure. Exact purchase region, volume, cellular SKU, tax and shipping are unknown. Espressif's sample-price references ($1.90 C3 and $2.50 classic ESP32) provide a sanity check only [S7,S8]. No verified SIM800/A7672 volume quote was obtained; do not interpret range midpoints as validated landed cost.

| Per-unit item | C3 + SIM800C allowance | C3 + LTE Cat-1 allowance |
| --- | ---: | ---: |
| MCU module | $2–5 | $2–5 |
| Cellular module | $4–9 | $12–25 |
| SIM holder, cellular antenna, RF passives/connectors | $2–5 | $3–7 |
| Regulators, protection, capacitance, UART support | $3–6 | $3–7 |
| PCB and assembly | $4–8 | $4–8 |
| Enclosure and mechanical parts | $3–7 | $3–7 |
| Certified external PSU and cable | $4–8 | $4–8 |
| Programming, key injection, functional test, packaging | $3–6 | $3–6 |
| **Subtotal** | **$25–54** | **$34–73** |
| **Planning reserve +20%** | **$30–65** | **$41–88** |

One-off dev-board/carrier prototype allowance: roughly $45–90 for SIM800 path or $70–140 for LTE path, excluding bench instruments, shipping/tax and engineering. ESP8266 cost saving is not established and is unlikely to justify reduced lifecycle/security margin without an actual supplier comparison. Recurring SIM subscription/SMS, cloud operations and customer support are excluded. Also excluded: engineering NRE, PCB respins, tooling, lab certification, import costs, warranty/returns and channel margin; selling price cannot be inferred from BOM.

RFQ gate: get two traceable supplier quotes with quantity breaks, exact revision, lead time, PCN/EOL terms, certifications, warranty and country of origin. Avoid untraceable recycled modules. Verify antenna keep-outs and enclosure detuning, thermal margins, ESD, RF coexistence and burst-power integrity. Certified radio modules do not automatically certify the complete product; determine applicable radio/EMC/safety/environmental obligations for each sales region with a test lab. No claim of legal compliance is made. SIM800 power design must tolerate documented ~2 A transmit bursts at its specified rail; do not apply a breakout's input voltage to a bare module [S19].

## Qualification evidence mapped to the approved roadmap

The [ESP32 + SIM800C A–F roadmap](firmware-architecture.md) controls implementation order. HCQ rows below are evidence categories, not a replacement roadmap or authorization to implement different hardware. Phase A software preparation exists; physical acceptance remains pending.

Effort estimates assume one experienced engineer, available boards/SIMs and timely operator answers; they are not calendar commitments. Stages requiring firmware or infrastructure remain **planned only**, pending the next work instruction. Overall HCQ execution approximately 4–6 engineer-weeks, plus procurement/operator lead time; minimum soak periods contribute elapsed time.

| Gate / estimate | Deliverable | Exit evidence |
| --- | --- | --- |
| HCQ-0 — desk assessment, completed | this matrix, recommendation, risks and sources | documentation synchronized; no hardware qualification claimed |
| HCQ-1 — market/BOM freeze, 2–3 days | country/operator matrix, exact existing ESP32 board and SIM800C carrier, supplier quotes | operator lifespan/plan check; board/power inventory; prototype component list |
| HCQ-2 — bench feasibility, 4–6 days | power/UART/Wi-Fi/TLS measurements | rail stays in specification under weak-signal TX; genuine mTLS, wrong-cert rejection; RAM gates and stack margins pass |
| HCQ-3 — reliability/provisioning, 5–7 days | disconnect and claim/replay evidence | 1,000 reconnects; two tenants/multiple devices; expired/revoked identity and stolen/reused claim rejection; no duplicate sends |
| HCQ-4 — update/recovery, 3–5 days | image layout, signed update and recovery evidence | tampered/wrong-target image rejected, power-cut rollback, journal preservation, controlled anti-rollback tests |
| HCQ-5 — operator pilot, 5–7 days including soak | per-operator SMS record + qualification report | >=72-hour soak; real incoming/outgoing Persian/English/multipart; SIM removal/full-storage/power-loss; any future LTE testing requires explicit approval |
| After HCQ sign-off | protocol/journal implementation, cloud fleet foundation, dashboard integration | prior product roadmap resumes using measured limits |

For each qualified modem/operator pair, capture SIM plan/host network, MCC/MNC, firmware, band, registration mode, measured signal, power rail trace, send/receive outcome and delivery-report availability. At least two units per candidate should undergo power-cut/recovery tests; one lucky dev board is insufficient. Unknown submission tests must show zero automatic second submissions, even if this means unresolved outcomes. Standard tests remain hardware-independent; HIL records are separate.

Risk register: **critical** SIM800C 2G availability/sunset (LTE-only SMS remains an unapproved-alternative research risk); **high** power instability, duplicate-send boundary, identity provisioning/OTA recovery and flash corruption; **medium** Wi-Fi compatibility, credential expiry, supply variation and underestimated certification cost. Owners: hardware lead for power/RF/BOM; firmware lead for memory/journal/OTA; backend/security lead for ownership/ACL; product lead for operators/support period. One engineer may hold multiple roles, but each gate needs recorded evidence and explicit disposition.

## Sources and evidence limits

Accessed 2026-11-30. Manufacturer figures are conditions-specific; recommendations/budgets above are engineering judgments. Live pages may change; capture exact datasheet and SDK revision with bench reports.

- S1: [ESP8266EX datasheet](https://documentation.espressif.com/0a-esp8266ex_datasheet_en.html)
- S2: [ESP32-C3 datasheet v2.5](https://documentation.espressif.com/esp32-c3_datasheet_en.pdf)
- S3: [ESP32-WROOM-32E datasheet](https://documentation.espressif.com/esp32-wroom-32e_esp32-wroom-32ue_datasheet_en.html)
- S4: [ESP8266 BearSSL memory requirements](https://arduino-esp8266.readthedocs.io/en/latest/esp8266wifi/bearssl-client-secure-class.html)
- S5: [Espressif longevity commitment](https://www.espressif.com/en/products/longevity-commitment1)
- S7: [C3 module ordering/sample prices](https://www.espressif.com/en/products/modules/esp32-c3-series)
- S8: [Classic ESP32 module reference price](https://www.espressif.com/en/products/modules/esp32/wroom-32)
- S9: [SIM800C specifications](https://en.simcom.com/product/SIM800C.html)
- S10: [Traficom 2G closure guidance](https://traficom.fi/fi/viestintaverkot/2g-verkkojen-sulkeminen)
- S11: [Deutsche Telekom planned 2G closure](https://www.telekom.com/en/newsroom/latest-updates/media-information/2024/10/2g-switch-off-ensures-better-network)
- S12: [Ofcom network retirement guidance](https://www.ofcom.org.uk/phones-and-broadband/coverage-and-speeds/3g-switch-off?language=en)
- S13: [Telstra mobile terms, 2G closure](https://www.telstra.com.au/content/dam/tcom/personal/consumer-advice/pdf/consumer/mobilegeneral.pdf)
- S14: [SIMCom A7672 regional specifications](https://www.simcom.com/product/A7672.html)
- S15: [ESP-IDF ESP-TLS](https://docs.espressif.com/projects/esp-idf/en/stable/esp32c3/api-reference/protocols/esp_tls.html)
- S16: [ESP-MQTT component](https://docs.espressif.com/projects/esp-idf/en/stable/esp32c3/api-reference/protocols/mqtt.html)
- S17: [ESP-IDF OTA and rollback](https://docs.espressif.com/projects/esp-idf/en/stable/esp32c3/api-reference/system/ota.html)
- S18: [ESP-IDF provisioning](https://docs.espressif.com/projects/esp-idf/en/stable/esp32c3/api-reference/provisioning/provisioning.html)
- S19: [SIMCom SIM800 hardware guide, distributor-hosted](https://www.simcombaltic.com/pdf/SIM800_Hardware%20Design_V1.10.pdf)
