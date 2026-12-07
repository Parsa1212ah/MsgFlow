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

## ESP32 Wi-Fi test result

The current Wi-Fi image rebuilt successfully (`msgflow_phase_a.bin`, 13% app
partition free) and was flashed to the verified ESP32 on `COM5`. `esptool`
identified an ESP32-D0WDQ6 revision 1.0 with MAC `ec:94:cb:6d:73:80`, and
verified bootloader, application and partition-table hashes.

The serial monitor then showed the image booting and finding saved Wi-Fi
credentials, but association failed five times with reason `201` and ended in
`RETRY_EXHAUSTED`. No DHCP, DNS or HTTPS step was reached. This is a physical
Wi-Fi failure for the current network state, not an MQTT result.

The Wi-Fi image used for this run logged `mqtt_tls: client_not_implemented`
and did not attempt MQTT. Combined with the server's loopback-only, non-TLS
listener, a physical ESP32 MQTT test was not possible with that image.

## ESP32 MQTT/TLS diagnostic image

The repository now contains a separate `MSGFLOW_MQTT_TEST` profile in
`firmware/esp32`. It is intentionally opt-in and mutually exclusive with the
SAFE_BOOT, Wi-Fi, AT and SMS diagnostic profiles. The image requires local
SSID/password and broker credentials in ignored `sdkconfig.mqtt`, rejects
plaintext broker URIs, synchronizes trusted time with a bounded SNTP wait,
attaches the ESP-IDF certificate bundle, connects with MQTT 3.1.1, publishes
one configured health payload at QoS 1, waits for the broker `PUBLISH_ACK`, and
then shuts down. It never logs credentials or the
payload and does not implement production registration, durable queues or
automatic SMS command handling.

The build completed locally on 2026-12-07 in `firmware/esp32/build-mqtt` and
produced `msgflow_phase_a.bin`; no MQTT image was flashed because the verified
staging broker still has no public TLS listener or ESP32-ready per-device
credentials. Therefore no physical ESP32 MQTT result is claimed. The exact
build/flash commands and the fail-closed configuration are documented in the
firmware README above.
