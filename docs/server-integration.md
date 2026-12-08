# MsgFlow server integration target

## SMSRelay domain layout

The product domain is `smsrelay.ir`. Public services use separate hostnames
behind the existing reverse-proxy layer:

| Function | Hostname |
| --- | --- |
| Customer panel | `app.smsrelay.ir` |
| Backend API | `api.smsrelay.ir` |
| Device MQTT/TLS | `mqtt.smsrelay.ir` |
| Device setup | `setup.smsrelay.ir` |
| Service status | `status.smsrelay.ir` |

`MsgFlow.relaynode.ir` remains a compatibility hostname during migration. The
ESP32 endpoint stays configurable so migration does not require forced device
firmware updates.

The official, configurable server hostname is `MsgFlow.relaynode.ir`. Firmware
must resolve this name through DNS and must never hardcode a server IP address.
The ESP32 Wi-Fi diagnostic uses it for DNS verification and defaults its HTTPS
probe to `https://MsgFlow.relaynode.ir/`. The same hostname is reserved as the
future MQTT-over-TLS server target, subject to the broker requirements below.

## Current verified state

As reported on 2026-12-02:

- DNS points `MsgFlow.relaynode.ir` to both RelayNode cluster servers.
- Both servers return HTTP 200 through the current RelayNode platform.
- The existing RelayNode wildcard certificate validates for the hostname.
- No new process or unrelated platform configuration was added.

This establishes a suitable DNS and HTTPS target for the Wi-Fi internet test.
It is not evidence that an ESP32 has connected or that every DNS answer is
reachable from the device's network. A private staging broker was added later;
its validation is recorded below.

## Firmware configuration

`CONFIG_MSGFLOW_SERVER_HOST` holds the DNS hostname and defaults to the official
value. `CONFIG_MSGFLOW_WIFI_TEST_URL` independently holds the complete HTTPS
diagnostic URL. Wi-Fi SSID/password and the setup-AP password remain in ignored
local sdkconfig files or NVS and are never logged or committed.

The physical ESP32 passed association, DHCP and DNS, then ESP-IDF 5.5.2's legacy
certificate-bundle verifier rejected the server's verified X2-terminated chain
three times. For this HTTPS request only, firmware now embeds the official
self-signed ISRG Root X2 certificate and supplies it through `cert_pem` and
`cert_len`; it does not use the legacy bundle callback or pin the RelayNode leaf.
The verified Root X2 SHA-256 fingerprint is
`69:72:9B:8E:15:A8:6E:FC:17:7A:57:AF:B7:17:1D:FC:64:AD:D2:8C:2F:CA:8C:F1:50:7E:34:45:3C:CB:14:70`.

Normal full-chain, hostname and certificate validity-date validation remain
enabled. After DHCP, bounded SNTP synchronization establishes wall time before
HTTPS; failure stops the probe rather than weakening verification. A DNS result
alone is not considered internet connectivity: the test also requires TLS and
a 2xx HTTP response. DNS/HTTPS failures retain three bounded attempts. The fix
was physically verified on the ESP32 on 2026-12-03: SNTP, DNS, TLS peer
verification and an HTTP 200 response all passed after the diagnostic task-stack
fix. This confirms HTTPS transport only; it does not establish MQTT readiness.

## Staging broker validation (2026-12-08)

A private Mosquitto staging broker is installed on the Aschkan server for
protocol tests. It is intentionally not a production endpoint:

- Mosquitto keeps the existing local `127.0.0.1:1883` listener and now also
  listens on TLS `0.0.0.0:8883`.
- The TLS listener uses the existing `smsrelay.ir` wildcard certificate,
  TLS 1.2, password authentication and an isolated diagnostic ACL.
- Anonymous clients are disabled; the test identity is stored outside git.
- The staging ACL grants `smsrelay/v1/devices/device-test/#` and explicitly
  denies another device namespace.
- `mqtt.smsrelay.ir` has an A record for the server public address.
- PostgreSQL 17 is installed for staging and listens only on
  `127.0.0.1:5432`.

Server checks passed: authenticated TLS QoS 1 publish/subscribe delivery on
the server, invalid credential rejection and cross-device ACL delivery drop.
The external workstation check to `mqtt.smsrelay.ir:8883` is still blocked by
the upstream gateway port-forward configuration; this is not a DNS or
Mosquitto listener failure. No ESP32 MQTT result is claimed until that path is
opened and tested.

## Requirements before ESP32 MQTT connection testing

The production MQTT phase remains blocked until all of these are explicitly
supplied and verified. For the current bounded staging diagnostic, the server
TLS listener and test credentials exist, but the gateway forward is still
missing:

- A broker is running and reachable for `MsgFlow.relaynode.ir`.
- The MQTT protocol/version and TLS listener port are approved.
- The broker presents a certificate valid for `MsgFlow.relaynode.ir`, with a
  trust chain supported by the device and a defined rotation policy.
- Per-device authentication is selected and provisioned; no shared fleet secret.
- Broker ACLs and the exact device topic namespace are approved.
- QoS, keepalive, session/reconnect behavior and payload limits are defined.
- The ESP32 has a trusted-time strategy suitable for certificate validation.
- TLS heap use and simultaneous Wi-Fi/SIM800C behavior pass bench testing.
- Failure logging remains sanitized and never exposes credentials, keys, phone
  numbers, message bodies or MQTT payloads.

Do not infer a public port, username, password, client certificate, CA, topic
or broker implementation from the working HTTPS endpoint. The staging test
proves broker behavior on the server only; it does not prove DNS, public
reachability, TLS, or ESP32 connectivity.
