# Prototype device hello and MQTT validation

## Scope

This document tracks a lab-only ESP32 enrollment handshake followed by the
existing MQTT/TLS health-publish diagnostic. It is not the production device
identity, onboarding, command, or SMS architecture.

The image uses the existing ESP32 + SIM800C product direction, but does not
initialize the SIM800C. It reads Wi-Fi credentials already stored in NVS,
synchronizes time, connects to the configured MQTT staging endpoint over TLS,
and publishes the pre-existing non-SMS health diagnostic. Before MQTT, it makes
one authenticated HTTPS `POST /api/v1/device/hello` to the configurable URL
whose default is `https://smsrelay.ir/api/v1/device/hello`.

## Identity and authorization boundary

- The device identifier is `esp32-` followed by the lowercase ESP32 Wi-Fi STA
  MAC in hex. The API checks that identifier and a SHA-256 digest of a random
  256-bit bootstrap bearer.
- The raw bearer is generated for one physical prototype, passed through the
  local build environment, and rendered into an ignored generated header under
  `build-enrollment`. It must not be added to `sdkconfig`, source control,
  tickets, screenshots or logs. A copied firmware image contains this temporary
  bearer until it expires, so treat the image as sensitive too.
- The database stores only the SHA-256 digest. The credential is scoped to the
  single UID and given a short expiry. The hello route only updates `last_seen`
  and returns a sanitized ownership state; it cannot change ownership, read
  tenant data, queue commands or send SMS.
- Repeating an authorized hello before expiry is intentionally idempotent. The
  device can retry if the server commits but the HTTPS response is lost.
- Ownership remains `unclaimed` until an authenticated customer explicitly
  claims the device with a separate expiring claim code. Device authentication
  and customer ownership are separate.
- MQTT still uses the existing shared staging diagnostic username/password from
  the ignored `sdkconfig.mqtt`. This is not a production per-device credential
  and must not be reused to process customer commands.

## Prototype sequence

1. Generate a cryptographically random 32-byte bearer locally; keep it only in
   the active shell environment and never print it.
2. Insert its lowercase SHA-256 digest into `app.device_credentials` for the
   exact device UID as `bootstrap_token`, expiring it within one hour. Revoke
   any older active bootstrap credential for this same prototype first.
3. Build the `build-enrollment` variant with `MSGFLOW_DEVICE_BOOTSTRAP_TOKEN`
   set only in that process environment. Never flash an image built with a
   placeholder token.
4. Flash without erasing NVS so the provisioned home Wi-Fi credentials remain.
5. Observe logs for Wi-Fi/IP/time synchronization, `device_enroll hello=PASS`
   with ownership still unclaimed, MQTT/TLS connection and diagnostic publish
   acknowledgement. Logs must not contain credentials or payload secrets.
6. Revoke the bootstrap row immediately after validation; do not leave it active
   until natural expiry once testing has finished.

The bootstrap is not a durable reconnect credential. A later firmware design
must exchange a claim-bound one-time code for a device-scoped credential, store
it using an approved secure-storage design, rotate it, and support revocation.
That lifecycle is not implemented here.

## Validation record

Physical run on 2026-12-11 used the registered ESP32-D0WDQ6 at COM5. The
enrollment image built and flashed successfully, but the saved Wi-Fi network was
not visible to the board. ESP-IDF reported disconnect reason `201` (no AP found)
through the full 30-second connection deadline. As a result, the firmware never
attempted HTTPS hello or MQTT. The temporary bearer was revoked and SAFE_BOOT
was rebuilt, flashed, and observed on the same board afterward.

| Check | Result |
| --- | --- |
| Customer API unit tests, including hello retry and invalid-token behavior | Passed locally; 31 tests total |
| ESP-IDF enrollment diagnostic build | Passed with a short-lived real token; image size 993,008 bytes, about 5% headroom in the existing 1 MiB app partition |
| Enrollment image flash and boot | Passed on the physical ESP32; Wi-Fi connection timed out before cloud stages |
| HTTPS hello on physical ESP32 | Not reached; Wi-Fi disconnect reason 201 (SSID/AP not found) |
| MQTT/TLS staging publish on physical ESP32 | Not reached; previous MQTT checks are not evidence for this enrollment build |
| SAFE_BOOT restore | Passed; flashed and observed after the failed Wi-Fi attempt |
| Physical SIM800C/SMS behavior | Not exercised by this image |

## Known gaps and risks

- This test uses one staging MQTT credential for all diagnostic builds. No
  per-device broker ACL or credential issue/rotation exists yet.
- The hello endpoint does not issue a persistent identity credential, and the
  ESP does not persist cloud authentication state.
- Device commands, durable acknowledgements, deduplication, outbox publishing,
  tenant-scoped broker ACLs, ownership transfer, and production OTA remain
  unimplemented.
- The built image is close to the current 1 MiB application partition limit.
  Do not add components to this image without checking size; a later OTA design
  needs an explicit flash/partition review.
- Cloud connectivity tests require the configured DNS name, valid TLS chain,
  API service, and broker to remain available. No SMS submission is attempted.
- Before retrying, make the saved 2.4 GHz Wi-Fi SSID available in range or use
  the approved provisioning/recovery path to replace the saved network. This
  run did not test DNS, TLS, the API hello, or MQTT because Wi-Fi association
  never completed.
