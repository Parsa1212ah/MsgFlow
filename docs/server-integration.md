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
firmware updates. The current device MQTT hostname is `mqtt.smsrelay.ir`; it
is a dedicated virtual-host route on the existing HTTPS reverse proxy, not a
separate server or public listener.

The ESP32 Wi-Fi diagnostic still uses `MsgFlow.relaynode.ir` for its HTTPS
probe. MQTT uses the configurable `mqtt.smsrelay.ir` hostname and WSS path
`/mqtt`; firmware must resolve DNS and must never hardcode a server IP address.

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

- Mosquitto keeps the existing local `127.0.0.1:1883` listener and has a
  WebSocket listener bound only to `127.0.0.1:9001`.
- The public `mqtt.smsrelay.ir` route is served by the existing HTTPS reverse
  proxy on 443, which forwards WebSocket Upgrade traffic to that loopback
  listener. TLS terminates at the existing wildcard certificate for
  `smsrelay.ir`.
- No separate public MQTT listener or router port-forward is used.
- Anonymous clients are disabled; the test identity is stored outside git.
- The staging ACL grants `smsrelay/v1/devices/device-test/#` and explicitly
  denies another device namespace.
- `mqtt.smsrelay.ir` has an A record for the server public address.
- PostgreSQL 17 is installed for staging and listens only on
  `127.0.0.1:5432`.

The server-side route was verified on 2026-12-08: an external workstation
completed TLS verification and received an HTTP 101 WebSocket upgrade at
`https://mqtt.smsrelay.ir/mqtt`. An authenticated MQTT 3.1.1 client then
received CONNACK and completed a QoS 1 publish through the proxy with PUBACK.
The physical ESP32 subsequently passed the same WSS path: ESP-IDF validated the
broker certificate, MQTT CONNECT succeeded, and a QoS 1 diagnostic publish
received PUBACK. This is staging transport evidence, not production device
provisioning or SMS execution.

The `smsrelay.ir` and `shoppix.ir` HTTPS routes were also checked server-side
and returned HTTP 200 with valid certificates. The route is selected by the
exact `mqtt.smsrelay.ir` host and forwards only WebSocket upgrade traffic to
the loopback broker listener, so these checks found no impact to the tested
web routes. Earlier ESP32 runs failed Wi-Fi association with reason 201; the
later COM5 MQTT test connected to Wi-Fi, obtained DHCP, synchronized time and
completed WSS/MQTT. SAFE_BOOT was restored after the test.

## Requirements before ESP32 MQTT connection testing

The server-side and one physical ESP32 staging path are now verified.
Production fleet connectivity and SMS command execution remain blocked until
device onboarding and the production policy are implemented and verified. The staging endpoint uses
the existing public HTTPS listener and does not require gateway port
forwarding:

- Staging broker endpoint: `mqtt.smsrelay.ir`, MQTT 3.1.1 over WSS on HTTPS
  port 443 and WebSocket path `/mqtt`.
- The broker route presents a certificate valid for `mqtt.smsrelay.ir`; the
  ESP32 firmware must continue full TLS and hostname validation.
- Provision unique per-device authentication; the staging test identity is not
  a fleet credential and no shared fleet secret is allowed.
- Approve production broker ACLs and the exact device topic namespace; the
  current `device-test` ACL is only a staging fixture.
- Define production QoS, keepalive, session/reconnect behavior and payload
  limits; the current diagnostic only verifies one QoS 1 publish.
- The ESP32 has a trusted-time strategy suitable for certificate validation.
- TLS heap use and simultaneous Wi-Fi/SIM800C behavior pass bench testing.
- Failure logging remains sanitized and never exposes credentials, keys, phone
  numbers, message bodies or MQTT payloads.

The staging test identity and ACL are not a production enrollment system and
must not be copied as fleet credentials. The server and ESP32 tests prove this
staging route and one QoS 1 publish; they do not prove production identity
enrollment, durable command handling, SMS execution or delivery.
