# ESP32 Phase A firmware

**Approved hardware (2026-12-01): existing ESP32 + SIM800C, ESP-IDF, home Wi-Fi uplink and outbound MQTT over TLS. No different MCU, Linux SBC or modem may be adopted without explicit user approval.** [Approval record](../../docs/decisions/README.md#adr-019-hardware-approval-and-provenance--accepted).

Baseline: installed ESP-IDF **5.5.2**, classic `esp32` compile target. Exact user's board remains unconfirmed; this is not a board identification. No C3/8266 migration. See [hardware specification](../../hardware/prototype/esp32-sim800c.md) before connecting hardware.

Use the existing specification's [Conditional pin assignments](../../hardware/prototype/esp32-sim800c.md#conditional-pin-assignments), [Power and protection](../../hardware/prototype/esp32-sim800c.md#power-and-protection) and [Inspection evidence required](../../hardware/prototype/esp32-sim800c.md#inspection-evidence-required) sections as the single wiring authority. Firmware GPIO25/26 are a conditional test profile, not proof of header compatibility; GPIO27 PWRKEY control is not implemented. Do not infer extra pins from SDK defaults.

Default image only reports nonsecret chip/flash/heap/reset diagnostics. It does not configure modem GPIO/UART, initialize networking, erase NVS or issue AT/SMS commands. `board_support` owns the optional finite UART jumper test. Phases Bâ€“F are not implemented.

From an activated ESP-IDF 5.5.2 shell, in this directory:

```powershell
idf.py --no-ccache -B build-safe -DIDF_TARGET=esp32 build
```

The 2 MiB flash setting is a conservative compile default, not an assertion about fitted flash. Confirm chip and flash before changing configuration or flashing. `idf.py --no-ccache -B build-safe -p COMx flash monitor` is a manual HIL step only after board identification. No port is auto-selected. Never run erase-flash or eFuse commands as part of bring-up. Compiler caching is disabled here because the installed cache stalled in this environment; no SDK/global Git settings were changed.

Optional loopback **compile check** (does not flash; outputs are ignored by Git):

```powershell
python "$env:IDF_PATH/tools/idf.py" --no-ccache -B build-loopback '-DSDKCONFIG=sdkconfig.loopback' '-DSDKCONFIG_DEFAULTS=sdkconfig.defaults;sdkconfig.loopback.defaults' '-DIDF_TARGET=esp32' build
```

The opt-in preset asserts board confirmation and modem disconnection; it is not evidence those physical conditions hold. Before flashing that image, verify both and connect only GPIO25 â†’ GPIO26. Use the safe default image for first boot. A PASS can only be obtained from the running board, not a successful build. Both modes are finite; no modem reset/retry loop exists.

Do not add Wi-Fi passwords, keys, client certificates or the final domain to sdkconfig/source. Future network config is provisioned; credential slots and APIs are specified in [firmware architecture](../../docs/firmware-architecture.md).

## Diagnostic logging

Startup now reports each application diagnostic stage with ESP_LOGI/W/E and module tags: startup, chip, flash, memory, gpio, uart, sim800c, at, sim, registration, wifi and mqtt_tls. ESP-IDF's configured RTOS timestamp gives milliseconds since boot, not wall-clock time. INFO records progress/state; WARN records unknown readiness, timeouts and safety gates; ERROR records failed operations. Bootloader/SDK logs cover stages before app_main.

Read-only GPIO configuration snapshots for 25/26/27 report routing, input/output enable and pull configuration through the SDK dump, bracketed by timestamped gpio messages. The SDK's multiline dump itself is unprefixed. No pin mode, pull or output is changed in SAFE_BOOT; no input is enabled merely to read a voltage level. The dump does not establish physical wiring, voltage or board compatibility. Flash size is labeled configured/usable, not an independent fitted-capacity measurement. Memory logs show current free, minimum-ever free and largest internal allocation block.

Only an explicitly enabled loopback build logs UART driver installation, parameters, pin routing, flushing, transmit length, TX wait, bounded receive, byte counts, verification and cleanup errors. Test payload bytes are omitted. All original compile-time safety gates remain; compilation is not permission to flash/run it, especially while SIM800C is connected. UART1 modem/test initialization is distinct from the console UART initialized by ESP-IDF.

SIM800C driver, AT engine, SIM/network queries, Wi-Fi and MQTT/TLS are not implemented. Logs truthfully report NOT_INITIALIZED, INACTIVE or NOT_QUERIED; they do not simulate responses or report disconnected/absent as though queried. Actual AT exchanges, SIM state transitions and network connection events cannot be logged until their gated implementations exist. SAFE_BOOT sends no AT commands and accesses no credentials.

Future driver logging contract: allowlisted command labels (not full AT strings), transaction sequence, duration, byte counts, parsed OK/ERROR/CME/CMS numeric result and timeout stage only. Never dump raw modem responses/URCs, command parameters, SIM identifiers, phone numbers, SMS/PDU content, PINs, SSIDs/passwords, claim codes, tokens, private keys or MQTT payloads. Wi-Fi/MQTT/TLS adapters must log sanitized state/reason codes and validation outcomes at their actual event boundaries; failed or unattempted TLS must never be reported as authenticated. Do not enable verbose vendor transport logs without reviewing their secret exposure.

Hardware validation pending for this revision: capture safe boot with all diagnostic tags; verify GPIO configuration and absence of modem traffic; with separately approved board/modem-disconnected setup test loopback PASS, removed-jumper timeout and cleanup. No new firmware image was flashed during implementation. Earlier user-supplied safe-boot output is evidence for the previous image only.
