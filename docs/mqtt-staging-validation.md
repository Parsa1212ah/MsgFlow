# MQTT staging validation

Date: 2026-12-07

## Scope

This validation covers the private Mosquitto broker installed for SMSRelay
staging on the Aschkan server. It does not expose a production MQTT endpoint
and does not change the existing reverse proxy or DNS.

## Server configuration

- Listener: `127.0.0.1:1883` only
- TLS: not configured; no `8883` listener
- Anonymous clients: disabled
- Test identity: stored in the server-only password file (not committed)
- Allowed topic namespace: `smsrelay/v1/devices/device-test/#`
- Other-device namespace: explicitly denied in the current staging ACL

PostgreSQL 17 is also installed as a private local cluster and remains bound
to `127.0.0.1:5432`; application database/schema provisioning is still a
backend milestone.

## Results

| Check | Result |
| --- | --- |
| Broker service active | PASS |
| Authenticated QoS 1 publish/subscribe on allowed topic | PASS |
| Invalid credentials rejected | PASS (Mosquitto rc=5) |
| Cross-device ACL delivery | PASS (message dropped) |
| Broker public listener | NOT ENABLED (intentional) |
| MQTT over TLS | NOT CONFIGURED (intentional) |
| ESP32 connectivity | Wi-Fi image flashed; association failed (reason 201) |

The test identity is for broker smoke testing only. Device provisioning must
create a unique identity/ACL per physical ESP32 and must not reuse it.

## Next gate

Before a physical ESP32 MQTT test, provision a public TLS listener with a
certificate for the approved hostname, define the final topic contract and
per-device credentials, and then run the ESP-IDF MQTT client against that
listener. The staging password and loopback port must never be embedded in
firmware.

## ESP32 test result

The current Wi-Fi image rebuilt successfully (`msgflow_phase_a.bin`, 13% app
partition free) and was flashed to the verified ESP32 on `COM5`. `esptool`
identified an ESP32-D0WDQ6 revision 1.0 with MAC `ec:94:cb:6d:73:80`, and
verified bootloader, application and partition-table hashes.

The serial monitor then showed the image booting and finding saved Wi-Fi
credentials, but association failed five times with reason `201` and ended in
`RETRY_EXHAUSTED`. No DHCP, DNS or HTTPS step was reached. This is a physical
Wi-Fi failure for the current network state, not an MQTT result.

The current ESP-IDF image logs `mqtt_tls: client_not_implemented` and does not
attempt MQTT. Combined with the server's loopback-only, non-TLS listener, a
physical ESP32 MQTT test is not yet possible.
