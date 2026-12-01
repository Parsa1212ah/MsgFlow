# First-time setup and ownership architecture — revision 5

2026-12-01. **Design/security assessment only; not implemented.** Applies to the selected existing ESP32 + SIM800C and ESP-IDF 5.5.2. Does not advance the physical Phase A gate or replace the MCU. Supersedes earlier provisioning sketches where they conflict. Wi-Fi setup, device cryptographic identity and customer ownership are three distinct systems.

## 1. Recommended approach and feasibility decision

Use a temporary, unique-password WPA2-Personal SoftAP, a small browser UI hosted on the ESP32, automatic address assignment and optional captive discovery. **Credential entry requires authenticated HTTPS**, using a unique device-specific local-server key/certificate for a hostname beneath a dedicated MsgFlow setup domain. No shared wildcard private key, self-signed warning bypass, open AP, permanent public setup server or mandatory mobile app. The final domain remains provisioned configuration; placeholders below are logical names, not deployment values.

This is the preferred product architecture, conditional on browser/PKI/memory qualification. It is not a claim that ESP-IDF's standard SoftAP example delivers this customer experience out of the box. In particular, browser-trusted certificates expire: preloading one at manufacture without a renewal/recovery path is insufficient. Resolve the recovery gate below before consumer deployment. If this browser approach cannot meet the gate, explicitly review a trusted companion/native client using ESP-IDF Security 2; do not silently downgrade to a plaintext password form.

| Approach | Benefits | Limits / decision |
| --- | --- | --- |
| Open AP + HTTP form | Simple captive browser compatibility | Reject: nearby interception/impersonation and no authenticated origin |
| Unique WPA2 AP + HTTP form | Wi-Fi link encryption and low RAM | Insufficient for stated credential-endpoint requirement; shared PSK holders/evil twin risk; not selected |
| WPA2 AP + trusted local HTTPS | Browser origin authentication, encrypted form, no app | Recommended; per-device PKI, renewal, OS behavior and TLS heap are release gates |
| ESP-IDF SoftAP + protocomm Security 2 | SDK SRP6a/AES-GCM provisioning protocol | No ready browser UX guaranteed; serving its JavaScript over unauthenticated HTTP does not authenticate that code |
| BLE + trusted companion | SDK-supported provisioning path | Requires client/app availability; deferred fallback, not initial requirement |

The installed SDK exposes Security 2 and a SoftAP provisioning manager, while its captive example handles discovery/redirects rather than a secure product portal. ESP-IDF's Wi-Fi provisioning documentation describes these mechanisms; they are components, not a complete customer flow. [ESP-IDF 5.5.2 Wi-Fi provisioning](https://docs.espressif.com/projects/esp-idf/en/v5.5.2/esp32/api-reference/provisioning/wifi_provisioning.html)

### HTTPS, discovery and the offline certificate problem

During a physical setup window, DHCP supplies the local address and DNS. Resolve only the device's provisioned setup hostname to its AP address for credential entry. HTTP connectivity probes may receive a discovery page/link, but that page accepts **no credentials, account tokens or claim secrets**. Do not intercept arbitrary HTTPS or impersonate other sites. DHCP captive-portal advertisement and HTTP discovery are best-effort; neither guarantees auto-opening on every phone. The SDK example explicitly does not redirect HTTPS requests. [Espressif captive-portal example](https://github.com/espressif/esp-idf/blob/v5.5.2/examples/protocols/http_server/captive_portal/README.md)

The setup card prints a public device-specific HTTPS URL and QR, e.g. `https://<opaque-device-alias>.<setup-domain>/`. DNS-01 issuance can validate domain control without exposing the customer's device to inbound internet traffic. CA/DNS credentials stay on the backend, not on units; each unit retains its own local-server private key. Use a separate setup domain with no cloud login cookies and no customer PII in names (certificate transparency can expose hostnames). [ACME DNS-01](https://letsencrypt.org/docs/challenge-types/)

Renew local-server certificates while online, before expiry; retain correct chain/trust and key continuity. For shelf-expired/offline units, proposed recovery is a **public certificate repair package**, not Wi-Fi-secret entry over HTTP:

1. A physical-window-only, read-only HTTP page exposes a device-signed request containing public ID/alias, fresh nonce, existing public-key CSR and certificate-repair purpose. It cannot change identity, trust, endpoints or ownership.
2. User follows a guided switch back to internet and submits that public request to the genuine HTTPS MsgFlow support/setup site. Cloud verifies factory device identity, inventory binding, nonce lifetime and permitted hostname/key before arranging renewal. No DNS privilege or private key goes to the browser.
3. User returns to the AP and imports the short-lived cloud-signed repair package via a narrowly bounded public recovery endpoint. The device verifies pinned repair authority, current request nonce, exact device/key/hostname and package version; only the local public certificate chain changes. Replay or malicious packages cannot replace trust or identity.
4. Reopen the now-valid HTTPS page before entering any secret.

This recovery entails extra steps and depends on factory identity, cloud availability, CA issuance/rate limits and browser file/switch behavior. It needs a usability/security spike; it is **not implemented or approved for release**. Captive mini-browsers may require “Open in browser.” No blanket exception for expired certificates. If guided certificate repair is not usable, reconsider the provisioning transport before shipment. Never embed a shared long-lived certificate/key to avoid this problem. Browser crypto APIs also commonly require a secure context; do not assume Web Crypto is usable on arbitrary local HTTP. [MDN Web Crypto](https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API)

## 2. Customer setup flow

Product packaging includes power/antenna instructions, public setup URL/QR, a unique setup Wi-Fi password on a private card, and a separate concealed one-use claim token. QR used for normal setup contains only public URL/device alias; it contains no permanent credential or key. Claim entry can be manual or a second covered claim QR whose token is temporary and not a cloud credential.

1. Plug in the device with SIM/antenna installed per product instructions. Blue slow blink means ready to set up; SMS is disabled until ownership/operational readiness is confirmed.
2. Join `MsgFlow-Setup-<unique-suffix>` using the private setup password. Use a sufficiently long suffix (proposed 8 random display characters), not a 4-character identity/security boundary. Phone may say “No internet”; the guide says to stay connected for setup.
3. Captive discovery offers “Open secure setup.” If it does not appear, scan/open the printed HTTPS setup URL. No manual IP address, serial monitor or router settings are needed. Check that the alias shown matches the card.
4. Press the device Setup button when prompted to authorize a fresh local session. Device grants one short-lived HTTPS session; no reusable setup password is placed in URL/query/logs.
5. Choose the home network, or enter a hidden SSID, then enter its password. Support initial 2.4 GHz WPA2-Personal; open/enterprise/captive upstream networks are unsupported initially and explained in plain language. Password is masked and never redisplayed after submission.
6. Show separate steps: “Connecting to home Wi-Fi,” “Checking internet,” “Connecting to MsgFlow.” Try candidate credentials without overwriting the last known working configuration. “Password incorrect” differs from “Connected to Wi-Fi; internet unavailable.”
7. After association/DHCP succeed, save the encrypted configuration atomically. Cloud failure must not discard a valid home Wi-Fi configuration. Tell the user the setup network will close and ask them to reconnect their phone to home Wi-Fi/mobile data. AP+STA channel changes can temporarily disconnect the browser; it reconnects/polls the operation ID while the AP window remains open.
8. Device authenticates outbound to the enrollment service using its factory identity. Browser separately opens the **cloud HTTPS** account page; no cloud login/password is collected by the ESP32. Customer logs in and explicitly selects their organization (or personal workspace).
9. Redeem the claim token, verify the displayed device alias and press the device button during the cloud's two-minute confirmation window. Device acknowledges the exact claim transaction over its authenticated cloud channel.
10. Cloud commits ownership and activates operational permissions. Browser shows “Device connected to your account.” Device confirms activation, closes setup services and starts normal mode. Missing SIM/network service is a separate “Connected—SMS needs attention” state, not failed ownership.

Returning after an interrupted flow resumes the same operation/claim, not a fresh owner assignment. The dashboard is the source of truth for registration. A green LED is not sufficient evidence for cloud authorization.

## 3. Identity and claim data model

| Item | Purpose / storage / lifetime |
| --- | --- |
| Random Device ID + public alias | Inventory identity; never a password or tenant authority |
| Factory private key/certificate | Device authentication/enrollment only; protected device storage, never QR/logs; separately revocable |
| Local HTTPS key/certificate | Browser authenticates this setup server; distinct from factory/cloud key; renewed with bounded repair path |
| Unique AP password | Local Wi-Fi access only; private setup card, not normal public QR; physical-window limited; possession does not grant cloud ownership |
| Local setup session | Random token, bound to physical confirmation, AP interface and HTTPS session; 10-minute maximum; memory only |
| Claim token | Random >=128 bits, hashed/HMAC-peppered server-side, encrypted/redacted in transit; not device private key or operational API key |
| Claim transaction | Binds authenticated user/org, device, ownership generation, nonce and expiration; atomic confirmation/consume |
| Operational device credential | Outbound MQTT identity with exact-topic ACL; issued/activated after claim, rotatable and revocable |
| Wi-Fi secret | Device only; never cloud payload; encrypted candidate/active configuration with generation and integrity checks |

Token lifecycle proposal: concealed factory claim token expires after 12 months from issuance and is replaced through authenticated inventory/support recovery, not an expired-token bypass. A redeemed token reserves a pending claim for 10 minutes; physical challenge expires in 2 minutes. Failed/expired transactions do not acquire ownership, rate-limit repeated attempts, and invalidate their nonce. Consume the token on the successful atomic ownership transaction; reuse returns the same result only to that original authorized transaction, otherwise a generic rejection. Replacement revokes the old token and pending claims. Exact retail lifetime can change through policy without protocol changes.

Prevent stolen-code remote claims: code alone is insufficient; require fresh authenticated device presence and an explicit short button press after the challenge is armed. Long setup/reset presses cannot count. Only one pending claim per device, with capped reservation lifetime and throttles to prevent starvation. Physical setup UI may locally cancel a pending claim; cancellation does not reveal the claimant. Device itself cannot choose its tenant. Race two claimants: exactly one ownership row can commit under a unique active-owner constraint. Use transaction/idempotency keys and compare expected ownership generation.

## 4. State machine and timing

Persist configuration generation, ownership generation, credential state and journal; keep transient local session nonces in RAM. Connectivity state is separate from ownership state. A reboot or Wi-Fi loss never converts an owned unit to unclaimed.

```mermaid
stateDiagram-v2
  [*] --> BootCheck
  BootCheck --> SetupWindow: no Wi-Fi config
  BootCheck --> JoinWiFi: valid config
  SetupWindow --> CandidateTest: authorized HTTPS submit
  CandidateTest --> SetupWindow: auth/DHCP failure
  CandidateTest --> CloudConnect: Wi-Fi config committed
  JoinWiFi --> CloudConnect: DHCP success
  JoinWiFi --> NetworkRetry: unavailable
  NetworkRetry --> JoinWiFi: backoff
  NetworkRetry --> SetupWindow: physical setup request
  CloudConnect --> AwaitClaim: authenticated and unowned
  CloudConnect --> Operational: owned + authorized + reconciled
  CloudConnect --> CloudRetry: DNS/TLS/service failure
  CloudRetry --> CloudConnect: bounded retry/repair
  AwaitClaim --> ClaimPending: valid claim + device challenge
  ClaimPending --> AwaitClaim: expiry/cancel
  ClaimPending --> Operational: physical confirm + cloud commit + activation
  Operational --> NetworkRetry: link lost
  Operational --> SetupWindow: physical network-change request
  Operational --> RecoveryLocked: revoked/journal corrupt
  SetupWindow --> SetupClosed: timeout
  SetupClosed --> SetupWindow: physical button
```

`Operational` means cloud-authorized; SMS eligibility additionally requires SIM readiness, registration, quota/policy and a healthy execution journal. Claim committed but activation acknowledgement lost is reconciled from server binding on reconnect; never rollback ownership because of a lost packet.

Initial policies: setup window 10 min (physical press can restart); one session/client at a time; candidate association/DHCP deadline 45 s with at most three bounded attempts; keep UI usable between attempts. Five failed session-auth attempts per minute introduce backoff; no permanent lockout. Cloud reconnect uses full jitter 1 s to 5 min, distinguish certificate repair/revocation from network retry. Repeated internet failures do **not** automatically expose a setup AP on owned devices. Unconfigured first boot opens a bounded window; expiry leaves a visible action-required indication. No promise that SoftAP and station operations are disruption-free: one radio and channel transitions require HIL.

## 5. Local, cloud API and MQTT contracts (planned)

No endpoints in this table are implemented. Bound request bodies (initial 4 KiB local form, 2 KiB MQTT envelope), field lengths, request rate and allocation. Keep passwords out of URL paths/queries/errors. Store no secrets in browser localStorage/sessionStorage, cookies accessible to JavaScript, analytics or service workers.

| Surface | Endpoint / interaction | Authority and semantics |
| --- | --- | --- |
| AP discovery HTTP | GET `/`, OS probes | Static link/help only; GET-only, no secret inputs |
| Local HTTPS | POST `/setup/v1/session` | Physical-presence challenge; random short session with Secure/HttpOnly/SameSite cookie and CSRF token |
| Local HTTPS | GET `/setup/v1/networks`; GET `/setup/v1/status` | Authorized session; escaped SSIDs and sanitized connection state, never stored password |
| Local HTTPS | POST `/setup/v1/wifi-candidates` | Session+CSRF, SSID/security/password; returns operationId, asynchronous join/test |
| Local HTTPS | POST `/setup/v1/cancel`; DELETE `/setup/v1/session` | Discard candidate/session, preserve active config |
| Repair-only HTTP | GET `/repair/request`; POST `/repair/certificate` | Physical window; public signed request/package only; no Wi-Fi/claim secret accepted; pinned verification and tight size bounds |
| Cloud HTTPS | POST `/api/v1/device-claims` | Logged-in customer+CSRF/idempotency, claim token, authorized org; returns claimId/status/deadlines |
| Cloud HTTPS | GET `/api/v1/device-claims/{id}`; DELETE same | Only transaction creator/authorized org role; generic missing/foreign errors |
| Device HTTPS mTLS | POST `/device/v1/enrollment` | Factory identity; obtain narrow bootstrap policy and report capabilities; no customer password |
| Device HTTPS mTLS | POST `/device/v1/claims/{id}/confirm` | Device identity, fresh challenge, physical confirmation counter/nonce; device ID must match server challenge |
| Device HTTPS mTLS | POST `/device/v1/activation` | Fetch/reconcile operational certificate/ACL/config generation after committed claim |
| Cloud HTTPS | POST `/api/v1/devices/{id}/release`; POST `/api/v1/devices/{id}/transfer-intents` | Owner/admin + recent authentication; explicit lifecycle workflow, audit and idempotency |

An existing stable cloud response/error convention applies; invalid/replayed/expired claim has a generic message, rate limits return Retry-After, ownership conflict returns 409 without disclosing another customer's information. SIM/ICCID/account data are not used as claim passwords.

Before claim, bootstrap MQTT identity can subscribe only `msgflow/v1/devices/{id}/onboarding/commands` and publish `.../onboarding/events`; no SMS topics or tenant data. It receives short-lived claim challenge/config readiness notices, not secrets in retained messages. HTTPS confirmation commits ownership; an MQTT event is a hint, not proof of completion. Events include version, eventId, deviceId, claimId if applicable, ownershipGeneration, challenge nonce and expiry; validate against authenticated topic. No claim token, Wi-Fi secret or private key is in MQTT.

After activation, revoke bootstrap command privileges and enable existing per-device operational topics. MQTT QoS 1, no retained challenges/commands, application event dedup and acknowledgements; duplicate confirmation is idempotent and expired challenges fail. Provisioning challenges use trusted time/nonce and server-side deadlines. Claiming may use bootstrap MQTT over mTLS plus HTTPS sequentially if heap cannot sustain both. All connections originate at device; no router changes.

## 6. Security model and credential handling

Threats: nearby attacker/evil twin, leaked packaging token, malicious home-LAN client, compromised browser, other tenant, stolen hardware and faulty cloud/device state. Browser/device TLS and cloud identity keys are separate. Public physical access is a material risk; no claim of tamper-proof storage.

Serve setup HTTPS only during setup and only on the AP interface/subnet; explicitly reject station/LAN ingress even if a server binds all interfaces. No AP-to-internet routing. Use Host allowlist, same-origin checks, CSRF token, no permissive CORS, strict CSP/no remote scripts, escaped SSIDs, clickjacking prevention, no-store responses, small sessions and request timeouts. Disable credentialless HTTP forms even over WPA2. Validate every state-changing request against the current physical window/session; possession of IP/SSID does not authorize reconfiguration. Pin/redact recovery purposes so repair cannot become a general config-write endpoint.

Keep candidate Wi-Fi configuration in RAM, tell the IDF Wi-Fi driver to use RAM storage while testing, then explicitly commit encrypted settings. Check the manager's behavior instead of assuming it never persists candidates. Store active/candidate generations with a recoverable commit marker; power loss returns to last committed config. Wipe bounded secret buffers after use, avoid echoed debug logs/core dumps, and audit metadata only. NVS encryption with protected keys and a verified secure-boot/flash-encryption manufacturing profile is required for customer units. Development default firmware currently has **none of these provisioning protections implemented**. Espressif specifically recommends encrypted NVS for Wi-Fi credentials. [ESP-IDF security guidance](https://docs.espressif.com/projects/esp-idf/en/v5.5.2/esp32/security/security.html)

No blanket NVS erase on initialization failure; corruption enters recovery and preserves identity/execution evidence. Secure boot/flash-encryption/eFuse choices depend on the exact ESP32 silicon, so enabling them awaits board qualification. Root/repair trust anchors are manufacturer-controlled, never editable by a local form. Broker hostname is configuration delivered through trusted manufacturing/signed cloud config, not an arbitrary unauthenticated onboarding text field. Customer sees service availability, not technical domain management.

Claim QR security: prefer public setup QR plus concealed manual token; if a claim QR is supplied, use the approved cloud HTTPS origin with token in a fragment, consume into a POST and remove fragment immediately, no analytics/referrer leakage. Fragments can still be photographed or saved in history; do not treat them as safe permanent secrets. Use Referrer-Policy no-referrer and no third-party page assets. Never collect cloud authentication in a captive window impersonating the cloud site.

## 7. Recovery, reset and transfer

| Trigger | Action | What is preserved |
| --- | --- | --- |
| Wrong Wi-Fi password | Explain error, retry candidate in local portal; never expose submitted password | Last working configuration, ownership, journal |
| Router/SSID unavailable | Bounded retry; user may hold Setup for reconfiguration | No automatic unclaim/open AP |
| Wi-Fi connected, internet/cloud down | Save valid Wi-Fi, display amber status, reconnect outbound | Ownership and pending evidence; no need to re-enter password |
| DNS/TLS/certificate failure | Distinguish outage vs identity repair; no TLS downgrade | Keys/trust and pending evidence |
| Setup timeout | Stop AP/DNS/HTTP/HTTPS and clear session/candidate RAM | Committed configuration, identity |
| Power cut during claim | Query authoritative binding/generation on restart | No new owner and no duplicate operational activation |
| Device revoked | Disable remote sends, controlled recovery only | Audit/journal; no factory-reset bypass |
| Flash/journal corrupt | Quarantine execution, operator/support recovery | Never format-and-resend |

Button semantics proposed (debounced; timings validated for accessibility): short press confirms **only** an already armed two-minute claim or local-session challenge; 3-second hold opens network setup without clearing credentials; 10-second hold arms local factory reset with distinct red indication, release then short press within 10 seconds confirms. Cancel by waiting; held-at-boot/stuck switch does not confirm or repeatedly erase. ESP32 EN/reboot and BOOT pins are not the product's factory-reset button.

**Local factory reset means configuration reset, not ownership release.** Disable admission; preserve unresolved submission records/results and factory identity/trust. Clear Wi-Fi, local sessions, cached account label and user preferences, then enter bounded setup. Wipe content-bearing journal only after reconciliation/explicit controlled data-destruction policy; unresolved records must never be treated as unsent. Tell users that reset alone does not prepare a device for resale and may leave protected pending records for recovery. No claims of forensic erase of wear-leveled flash. Never erase the whole flash, eFuses or factory credential partition in a customer reset.

Ownership transfer is cloud-controlled: current owner reauthenticates, stops/drains work, revokes old operational access and initiates release. Server records a new ownership generation; device receives and acknowledges reconciliation/purge of old-tenant data, verifies reset, and receives a new claim token through an authenticated handover flow. New owner must prove local possession. Pending/unknown SMS blocks automated transfer until resolved or explicitly quarantined under audited policy; never retry it for the new owner. Old claim token cannot be reused. New tenant sees no old messages, metadata or events. Offline transfer remains pending until device purge/activation is acknowledged, not merely because the owner clicked release. Lost-account/theft recovery uses support proof-of-purchase and audit, never the printed serial alone.

## 8. LED and hardware requirements

Prefer one externally visible RGB status LED and a dedicated momentary Setup button; patterns also distinguish states without relying solely on color. Existing board onboard LED/BOOT button are not assumed suitable. GPIO assignments await exact board confirmation and must avoid modem pins, flash and boot straps. Use current-limiting resistors per LED channel, suitable drive circuitry if needed, button pull-up/debounce/ESD, readable device alias and durable public/private labels. No display, RTC, secure element or mobile app is mandatory for initial architecture; storage/key protection and trusted-time requirements still need measured implementation.

| State | LED pattern (proposed) | User meaning |
| --- | --- | --- |
| Boot/self-check | White steady, at most 5 s | Starting |
| Setup open | Blue slow blink, 1 s on/off | Join setup Wi-Fi |
| Testing home Wi-Fi | Blue double blink every 2 s | Connecting |
| Wi-Fi/internet/cloud retry | Amber slow blink | Check connection; saved settings retained |
| Awaiting account claim | Cyan single pulse every 2 s | Finish in MsgFlow account |
| Confirmation armed | Cyan rapid blink for <=2 min | Press Setup once |
| Operational and SMS-ready | Green steady | Ready |
| Cloud-owned but SIM/network issue | Amber double blink | Account connected; SMS needs attention |
| Setup expired | Blue brief flash every 5 s | Hold Setup to resume |
| Reset confirmation | Red rapid blink, <=10 s | Press once to confirm configuration reset |
| Revoked/corrupt/fatal | Red triple blink every 3 s | Recovery/support needed |

Priority: reset confirmation > fatal/revoked > confirmation prompt > setup > connectivity > SMS readiness. Cloud/browser status provides plain-language detail. LEDs do not expose claim secrets or encode account identity. Proposed blink timing isn't a hardware test result.

## 9. Implementation plan and acceptance gates

This document adds design work only; Phase A physical acceptance and phases B/C remain prerequisites for product integration. Split later implementation:

1. **D0 security/UX spike:** exact-board RAM/flash budget, SoftAP+HTTPS with browser-trusted per-device certificate, captive discovery/fallback, CA renewal and shelf-expired recovery. Test iOS Safari, Android Chrome, Windows/macOS browsers, captive windows, no internet and private-DNS behavior. No certificate bypass, manual IP or app installation to pass. If this fails, revise design before credential collection.
2. **D1 local setup:** bounded web server, physical sessions, encrypted candidate/active storage, network scan/hidden SSID, timeout/recovery, LED/button. Contract and negative tests; power cuts at every commit boundary; no secret logging. No ownership changes in this stage.
3. **D2 outbound trust/connectivity:** Wi-Fi/DNS/TLS retry, factory authentication, trusted-time handling and narrow bootstrap ACL. Validate RAM with local HTTPS then cloud TLS, sequence sessions if necessary.
4. **E1 ownership service:** claim/confirm/activation API, transaction races, idempotency, multiple organizations, revocation and ownership generations; audit all transitions.
5. **E2 customer journey:** browser/account handoff, role checks and two-unit/two-tenant isolation; closed AP after setup, SMS not admitted before authorization. Novice usability trials with no engineering tools.
6. **F lifecycle:** reset/transfer/power-loss tests, CA/key rotation, long-offline credential expiry, signed OTA recovery and fleet load/abuse tests.

Release gates: one claimant wins races; stolen token without physical confirmation fails; owned unit cannot be stolen via reset; stale MQTT cannot activate an old tenant; replayed certificate repair cannot change trust; password absent from HTTP/QR/logs/captures/browser persistence; Wi-Fi failure never erases ownership; physical reset never duplicates SMS; portal cannot be accessed over home LAN after timeout; lost activation response reconciles to the same owner. Verify candidate config/storage behavior against the pinned SDK and test corrupt NVS without auto-erasure.

Open facts: exact ESP32/flash, button/LED wiring, local TLS heap and browser behavior, CA issuance/renewal limits, certificate repair usability and factory identity injection. Final cloud/setup domain and PKI hosting will be supplied later; no infrastructure selection or deployment is performed now. Phase A source/build results and existing SMS tests remain intact; no onboarding behavior is claimed tested.
