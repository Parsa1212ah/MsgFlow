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
| ESP32 connectivity | BLOCKED; MQTT image is not implemented and the USB ESP32 was disconnected |

The test identity is for broker smoke testing only. Device provisioning must
create a unique identity/ACL per physical ESP32 and must not reuse it.

## Next gate

Before a physical ESP32 MQTT test, provision a public TLS listener with a
certificate for the approved hostname, define the final topic contract and
per-device credentials, and then run the ESP-IDF MQTT client against that
listener. The staging password and loopback port must never be embedded in
firmware.

## ESP32 test attempt

The current Wi-Fi image rebuilt successfully (`msgflow_phase_a.bin`, 13% app
partition free). Flashing was attempted on the previously used `COM5`, but
esptool reported that the port did not exist. Windows PnP identified `COM5` as
the Silicon Labs CP210x bridge with status `Disconnected`; `COM3`, `COM4`,
`COM6` and `COM7` were Bluetooth serial ports. No image was flashed and no
ESP32 Wi-Fi/MQTT hardware result is claimed.
