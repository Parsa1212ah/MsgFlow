# MQTT staging validation

Date: 2026-12-08

## Scope

This validation covers the private Mosquitto broker installed for SMSRelay
staging on the Aschkan server. It is not a production broker or device
provisioning service. The listener and DNS record are prepared for a bounded
ESP32 diagnostic, but the upstream gateway still has to forward the public
MQTT port.

## Server configuration

- Listener: existing local `127.0.0.1:1883` plus TLS listener `0.0.0.0:8883`
- TLS: existing `smsrelay.ir` wildcard certificate, TLS 1.2, certificate and
  key readable by Mosquitto only
- Anonymous clients: disabled
- Test identity: stored in the server-only password file (not committed)
- Allowed topic namespace: `smsrelay/v1/devices/device-test/#`
- Other-device namespace: explicitly denied in the current staging ACL
- DNS: `mqtt.smsrelay.ir` A record points to the server public address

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
| Broker TLS listener on server | PASS (`0.0.0.0:8883`) |
| Authenticated TLS QoS 1 loopback publish/subscribe | PASS (certificate verification bypassed only for server-local smoke test) |
| Broker public TCP reachability | BLOCKED (gateway port-forward missing) |
| MQTT over TLS from ESP32 | NOT YET PASSING (external path unavailable) |
| ESP32 MQTT diagnostic physical run | BOOT PASS; Wi-Fi association timeout before MQTT |
| ESP32 connectivity | Wi-Fi image flashed; association failed (reason 201) |

The test identity is for broker smoke testing only. Device provisioning must
create a unique identity/ACL per physical ESP32 and must not reuse it.

## Current external reachability gate

The server-side TLS/auth/ACL smoke tests pass, and the DNS record resolves to
the public server address. From the development workstation,
`Test-NetConnection mqtt.smsrelay.ir -Port 8883` is still false. The server is
behind gateway `192.168.11.1`; its firewall accepts the listener, but the
gateway has no verified TCP forward for public `8883`. Until the gateway maps
public TCP 8883 to the server LAN address, an ESP32 MQTT success cannot be
claimed. Do not weaken TLS or use a public IP as a workaround.

After the forward is added, repeat the external TCP check, then flash the
one-shot diagnostic. The staging password and loopback port must never be
embedded in committed firmware.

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

On 2026-12-08 the Wi-Fi diagnostic was flashed again after the MQTT run using
the saved NVS credentials. It reproduced five disconnections with reason `201`
and ended with `wifi_setup: PROVISIONING_FAIL: ESP_ERR_TIMEOUT`; no DHCP, DNS,
HTTPS or MQTT stage was reached. This confirms the current blocker is Wi-Fi
association/credentials or access-point state on the physical test network,
not an MQTT protocol result. SAFE_BOOT was restored after the run.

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

The build completed locally on 2026-12-08 in `firmware/esp32/build-mqtt` and
produced `msgflow_phase_a.bin` (0xe91c0 bytes; 9% free in the 1 MiB app
partition). The ESP32 chip on COM5 was detected and the diagnostic image was
flashed with verified hashes. The physical run booted correctly, but the board
could not associate with its saved Wi-Fi network during the 30-second bounded
window; it ended with `MQTT_DIAGNOSTIC_FAIL: ESP_ERR_TIMEOUT` before SNTP,
DNS, TLS or MQTT. This is a physical Wi-Fi reachability failure, not evidence
of broker failure or success. The SAFE_BOOT image was flashed back afterward
and booted with modem/network initialization disabled. The exact build/flash
commands and the fail-closed configuration are documented in the firmware
README above.
