# ESP32 Phase A firmware

**Approved hardware (2026-12-01): existing ESP32 + SIM800C, ESP-IDF, home Wi-Fi uplink and outbound MQTT over TLS. No different MCU, Linux SBC or modem may be adopted without explicit user approval.** [Approval record](../../docs/decisions/README.md#adr-019-hardware-approval-and-provenance--accepted).

Baseline: installed ESP-IDF **5.5.2**, classic `esp32` compile target. Exact user's board remains unconfirmed; this is not a board identification. No C3/8266 migration. See [hardware specification](../../hardware/prototype/esp32-sim800c.md) before connecting hardware.

Use the existing specification's [Conditional pin assignments](../../hardware/prototype/esp32-sim800c.md#conditional-pin-assignments), [Power and protection](../../hardware/prototype/esp32-sim800c.md#power-and-protection) and [Inspection evidence required](../../hardware/prototype/esp32-sim800c.md#inspection-evidence-required) sections as the single wiring authority. Firmware GPIO25/26 are a conditional test profile, not proof of header compatibility; GPIO27 PWRKEY control is not implemented. Do not infer extra pins from SDK defaults.

Default image only reports nonsecret chip/flash/heap/reset diagnostics. It does not configure modem GPIO/UART, initialize networking, erase NVS or issue AT/SMS commands. `board_support` owns the optional finite UART jumper test. Phases B–F are not implemented.

From an activated ESP-IDF 5.5.2 shell, in this directory:

```powershell
idf.py --no-ccache -B build-safe -DIDF_TARGET=esp32 build
```

The 2 MiB flash setting is a conservative compile default, not an assertion about fitted flash. Confirm chip and flash before changing configuration or flashing. `idf.py --no-ccache -B build-safe -p COMx flash monitor` is a manual HIL step only after board identification. No port is auto-selected. Never run erase-flash or eFuse commands as part of bring-up. Compiler caching is disabled here because the installed cache stalled in this environment; no SDK/global Git settings were changed.

Optional loopback **compile check** (does not flash; outputs are ignored by Git):

```powershell
python "$env:IDF_PATH/tools/idf.py" --no-ccache -B build-loopback '-DSDKCONFIG=sdkconfig.loopback' '-DSDKCONFIG_DEFAULTS=sdkconfig.defaults;sdkconfig.loopback.defaults' '-DIDF_TARGET=esp32' build
```

The opt-in preset asserts board confirmation and modem disconnection; it is not evidence those physical conditions hold. Before flashing that image, verify both and connect only GPIO25 → GPIO26. Use the safe default image for first boot. A PASS can only be obtained from the running board, not a successful build. Both modes are finite; no modem reset/retry loop exists.

Do not add Wi-Fi passwords, keys, client certificates or the final domain to sdkconfig/source. Future network config is provisioned; credential slots and APIs are specified in [firmware architecture](../../docs/firmware-architecture.md).
