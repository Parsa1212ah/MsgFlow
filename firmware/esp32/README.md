# ESP32 Phase A firmware

ESP-SIM is the RelayNode project; MsgFlow remains its firmware repository.
Main domain: `smsrelay.ir`. Legacy project hostname: `MsgFlow.relaynode.ir`.
See the [hardware test checklist](../../docs/hardware-testing.md).

**Approved hardware (2026-12-01): existing ESP32 + SIM800C, ESP-IDF, home Wi-Fi uplink and outbound MQTT over TLS. No different MCU, Linux SBC or modem may be adopted without explicit user approval.** [Approval record](../../docs/decisions/README.md#adr-019-hardware-approval-and-provenance--accepted).

Baseline: installed ESP-IDF **5.5.2**, classic `esp32` compile target. Exact user's board remains unconfirmed; this is not a board identification. No C3/8266 migration. See [hardware specification](../../hardware/prototype/esp32-sim800c.md) before connecting hardware.

Use the existing specification's [Conditional pin assignments](../../hardware/prototype/esp32-sim800c.md#conditional-pin-assignments), [Power and protection](../../hardware/prototype/esp32-sim800c.md#power-and-protection) and [Inspection evidence required](../../hardware/prototype/esp32-sim800c.md#inspection-evidence-required) sections as the single wiring authority. Firmware GPIO25/26 are a conditional test profile, not proof of header compatibility; GPIO27 PWRKEY control is not implemented. Do not infer extra pins from SDK defaults.

Default image only reports nonsecret chip/flash/heap/reset diagnostics. It does not configure modem GPIO/UART, initialize networking, erase NVS or issue AT/SMS commands. `board_support` owns the optional finite UART jumper test. An always-on prototype service profile now keeps Wi-Fi and MQTT/WSS active, but retail provisioning, modem lifecycle, partition migration and OTA remain incomplete. SAFE_BOOT and the bounded diagnostic profiles remain separate. See the [firmware readiness report](../../docs/firmware-production-readiness.md).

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

Do not add Wi-Fi passwords, keys or client certificates to committed sdkconfig/source. `mqtt.smsrelay.ir` is the planned device endpoint and remains configurable; `MsgFlow.relaynode.ir` is retained during migration. Future production credentials are provisioned; credential slots and APIs are specified in [firmware architecture](../../docs/firmware-architecture.md).

Wi-Fi reset button (provisioning image only): connect a normally-open external button between GPIO33 and GND. SAFE_BOOT and the MQTT diagnostic image do not compile this button handler, so pressing it in those images cannot start an AP. In the provisioning image, saved Wi-Fi credentials cause a STA connection test at boot; the AP is started automatically only when no credentials are saved. After the provisioning image has booted, hold the external GPIO33 button low for 10 seconds; it erases only the `msgflow_wifi` namespace and restarts into `MsgFlow-Setup-XXXX` at `http://192.168.4.1/`. The board BOOT/EN buttons are not substitutes. GPIO25/26 remain UART1 and GPIO27 remains reserved for future SIM800C PWRKEY control.

## Opt-in Wi-Fi internet diagnostic

The separate `MSGFLOW_WIFI_TEST` image uses ESP-IDF station mode, bounded reconnects, DHCP/IP reporting, configurable DNS and an HTTPS probe. SSID/password are local Kconfig values in ignored `sdkconfig.wifi`; they are never logged or committed. `CONFIG_MSGFLOW_SERVER_HOST` defaults to the official hostname `MsgFlow.relaynode.ir`, and the HTTPS URL defaults to `https://MsgFlow.relaynode.ir/`. No server IP is hardcoded. For this request only, the HTTPS client uses the embedded official self-signed ISRG Root X2 CA instead of ESP-IDF 5.5.2's legacy bundle callback. It still performs full chain, hostname and validity-date verification; it does not pin the RelayNode leaf certificate or enable an insecure option. After DHCP, a bounded SNTP synchronization (`CONFIG_MSGFLOW_SNTP_SERVER`, 15-second default timeout) supplies trusted wall time and fails closed before HTTPS if unavailable. DNS/HTTPS failures receive three bounded attempts with five-second waits so temporary internet loss can recover. Intentional Wi-Fi shutdown does not reconnect. This image does not start MQTT and does not change SIM800C UART1/SMS behavior.

After setting local credentials with `idf.py menuconfig`, build and flash only when authorized:

```powershell
python "$env:IDF_PATH/tools/idf.py" --no-ccache -B build-wifi "-DSDKCONFIG=sdkconfig.wifi" "-DSDKCONFIG_DEFAULTS=sdkconfig.defaults;sdkconfig.wifi.defaults" "-DIDF_TARGET=esp32" build
python "$env:IDF_PATH/tools/idf.py" -B build-wifi -p COM5 flash monitor
```

The physical recovery-button flow was previously validated: GPIO33 long-press exposed the setup AP, phone provisioning saved new credentials, and the board reconnected to Wi-Fi. On 2026-12-03 the board also passed SNTP, DNS and verified HTTPS to `MsgFlow.relaynode.ir` with HTTP status 200 after the Wi-Fi diagnostic main-task stack was increased to 8192 bytes. On 2026-12-08 the ESP32 passed the physical MQTT/WSS diagnostic at `mqtt.smsrelay.ir`: TLS verified, MQTT connected and the QoS 1 publish received PUBACK. SAFE_BOOT was restored and confirmed after the test. Production per-device onboarding and ACL lifecycle remain unimplemented. See [server integration requirements](../../docs/server-integration.md) and [staging validation results](../../docs/mqtt-staging-validation.md).

## Opt-in MQTT over TLS diagnostic

`MSGFLOW_MQTT_TEST` is a separate, one-shot diagnostic image. It starts the
ESP32 station with credentials supplied in the ignored `sdkconfig.mqtt` or,
when those fields are blank, from the existing `msgflow_wifi` NVS namespace,
requires a `wss://` DNS URI through the existing HTTPS listener on port 443,
synchronizes trusted time with the configured
SNTP server, validates the broker certificate with the ESP-IDF certificate
bundle, connects using MQTT 3.1.1, publishes one configured diagnostic payload
at QoS 1, waits for the broker `PUBLISH_ACK`, then stops all
network tasks. It does not initialize SIM800C, send SMS, claim a device, create
production queues, or retry a payload after an uncertain result. Logs contain
state, reason codes and message IDs only; Wi-Fi passwords, broker credentials,
certificates and payloads are never logged.

The generated `sdkconfig.mqtt` is ignored and must never be committed. Set the
local values with `idf.py menuconfig` or by editing that ignored file, then use
the dedicated build directory:

```powershell
python "$env:IDF_PATH/tools/idf.py" --no-ccache -B build-mqtt "-DSDKCONFIG=sdkconfig.mqtt" "-DSDKCONFIG_DEFAULTS=sdkconfig.defaults;sdkconfig.mqtt.defaults" "-DIDF_TARGET=esp32" menuconfig
python "$env:IDF_PATH/tools/idf.py" --no-ccache -B build-mqtt "-DSDKCONFIG=sdkconfig.mqtt" "-DSDKCONFIG_DEFAULTS=sdkconfig.defaults;sdkconfig.mqtt.defaults" "-DIDF_TARGET=esp32" build
python "$env:IDF_PATH/tools/idf.py" -B build-mqtt -p COM5 flash monitor
```

The diagnostic uses MQTT over WSS on `mqtt.smsrelay.ir:443/mqtt`. The existing
HTTPS reverse proxy terminates TLS and routes only that hostname's WebSocket
upgrade to a loopback-only Mosquitto WebSocket listener. No public 8883 listener
or router port-forward is required. The server certificate is validated with
ESP-IDF's CA bundle. A successful diagnostic means only that the broker
acknowledged one publish; it does not validate SMS delivery or production
device onboarding. See `docs/mqtt-staging-validation.md` for current server and
hardware test status.

## Local customer-panel SMS command profile

`MSGFLOW_MQTT_SMS_TEST` is a separate, bounded staging profile; SAFE_BOOT and
the default image remain unchanged. It connects over WSS/TLS, uses the
MAC-derived `esp32-<station MAC>` identity, subscribes only to
`smsrelay/v1/devices/<uid>/commands`, and publishes events on that device's
`events/device` and `events/message` topics. On connection it emits
`device.online` on connect and every 30 seconds during its bounded session,
allowing the customer worker to refresh last-seen status.

The firmware accepts only the version-1 `sms.send` schema (`command_id`, `to`,
`text`, and `expires_at`), with a valid UUID, an unexpired command no more than
five minutes ahead, an Iranian mobile number normalized by the independent
phone-normalization component, and bounded BMP/UCS-2 text. It uses SIM800C PDU
mode and preserves multipart encoding. No SMS is sent at boot; it is sent only
after a valid broker command. The device reports `MODEM_ACCEPTED`,
`MODEM_REJECTED`, `OUTCOME_UNKNOWN`, or `NOT_SUBMITTED` in an `sms.result` event.
`MODEM_ACCEPTED` means SIM800C returned `+CMGS` and final `OK`; it does not
prove handset receipt.

Before contacting the modem, a persistent NVS journal records the command ID,
expiry, event ID and result state; it does not store the recipient or message.
The journal remembers up to 32 still-valid commands. Any duplicate command ID
reuses the stored result and never resubmits; backend idempotency rejects
changed-content reuse. The irreversible
submission boundary is committed before Ctrl+Z; any later uncertainty is
reported as `OUTCOME_UNKNOWN`. A command-ID conflict is suppressed. Commands
are checked again at that boundary so an expired command cannot start modem
submission. The profile keeps the MQTT session open for its bounded configured
window and can process sequential commands; the customer worker dispatches at
most one in-flight SMS per device.

Use the ignored `sdkconfig.mqtt` and `sdkconfig.paneltest` files only. Configure
a unique device MQTT principal and ACL for this exact device's command and event
topics; the flash helper refuses to flash if the device principal matches the
shared diagnostic principal. The database migration, customer worker, broker
ACLs and device credentials must be deployed and verified separately before a
physical run. They are active for the one claimed prototype, not provisioned
for a retail fleet.

From an activated ESP-IDF 5.5.2 PowerShell in this directory:

```powershell
./paneltest.ps1 prepare
notepad ./sdkconfig.paneltest
./paneltest.ps1 build
./paneltest.ps1 flash-monitor
```

`prepare` copies local MQTT settings and enables explicit board/wiring gates.
Set a unique per-device MQTT username/password in the ignored panel profile.
The build requires no fixed destination or message; the customer panel
supplies those in each authenticated command. Flashing this profile enables
real SMS only after an MQTT `sms.send` arrives. Keep the approved wiring and
powered modem. Never erase the new `smsrelay_sms` NVS namespace to repeat a
command; expiry cleanup is automatic after trusted time is available. Restore
SAFE_BOOT after physical testing.

## Always-on prototype device service

`MSGFLOW_MQTT_DEVICE_SERVICE` is a separate, persistent ESP32 profile. It is
not limited to the five-minute panel-test window. It joins the configured home
Wi-Fi, retries trusted-time synchronization until TLS time validation is
possible, then connects to the configured MQTT-over-WSS endpoint. ESP-IDF
MQTT reconnects after transport loss; the firmware retries the device command
subscription every five seconds when needed and publishes `device.online`
every 30 seconds after result-journal recovery. Wi-Fi disconnect events trigger
STA reconnect attempts. Commands remain gated until the device is connected,
subscribed, and has reconciled stored results with the worker.

No SMS is sent at boot. Only an unexpired, device-scoped `sms.send` command can
start SIM800C work. The existing NVS journal, result acknowledgement,
duplicate suppression, and no-resend rule remain active. A disconnect cannot
cause the firmware to replay an SMS; it may only replay the stored result event.
Commands that expire while the device is offline must not be sent later.

Prepare the separate ignored configuration. It seeds from `sdkconfig.paneltest`
when present, otherwise from `sdkconfig.mqtt`, retaining local Wi-Fi and broker
settings without displaying them:

```powershell
.\deviceservice.ps1 prepare
notepad .\sdkconfig.device-service
.\deviceservice.ps1 build
.\deviceservice.ps1 flash-monitor
```

The device must have its own MQTT username and password with ACLs restricted
to its command subscription and event publications. The flash helper refuses
to flash if either credential matches the shared MQTT diagnostic profile. Wi-Fi
and broker secrets stay in the ignored local config. The selected board and
SIM800C wiring gates are enabled based on the owner's prior physical
verification; do not use this profile with the modem disconnected or UART pins
unverified.

The current build still uses the existing 1 MiB factory app partition and
2 MiB image-header setting. Its image has about 2% free space and no OTA slots;
the previously detected 4 MiB physical flash has not been used to change the
partition layout. This is a persistent engineering prototype, not a retail
release. Secure customer onboarding, credential rotation/revocation, the
continuous modem receive/URC worker, OTA rollback, and long-duration power/Wi-Fi
soak tests remain open. No server, DNS, broker, or reverse-proxy configuration
is changed by this firmware work.

Earlier hardware state: the persistent image initially compiled, but the first
flash attempts were blocked because another monitor held COM5. That state was
superseded by the verified persistent-service flash recorded below.

Physical verification on 2026-12-13: the opt-in panel-test image was flashed to
COM5 with image hash checks. The attached ESP32 announced `device.online` to
the live worker. One customer HTTPS request reached the device; it reported
`OUTCOME_UNKNOWN` after modem submission. The owner confirmed that the complete
Persian multipart SMS arrived on the phone. Echoed long PDU data is a possible
reason for the missing modem acknowledgement; the SMS path now requires `ATE0`
before `AT+CMGF=0`. The active image also accepts a strict `device.ping`
command and publishes PONG on the device event topic without accessing UART1.
It built at 0xf92b0 bytes, was flashed with hash verification and returned a
backend-confirmed PONG through the public HTTPS API. A second one-time HTTPS
SMS request then produced `+CMGS` and final `OK` for both 82-character Persian
message parts; the backend stored `accepted`. The owner reported an incomplete
display on an old keypad phone and said the phone may be responsible. Complete
handset reassembly remains unverified. A host test independently decoded the
production encoder's PDU parts and exact text; see `python tests/test_sms_pdu.py`.

The result acknowledgement path then passed physical HIL without another SMS:
the ESP32 replayed one old journaled result, the worker deduplicated and
acknowledged it after database commit, and the device durably marked it in
NVS. A later replay showed `pending count=0`. After a controlled reboot, Wi-Fi,
trusted time and WSS MQTT recovered; the journal still reported `pending
count=0`, and `device.online` was published only after recovery. No modem
submission occurred in this test. The panel-test image used for that HIL run was
0xf9fd0 bytes, with 0x6030 bytes (about 2%) free in the current 1 MiB app slot.
It had no OTA layout and was not a production image. Its five-minute session
was later replaced on the physical board by the persistent engineering profile
documented below. No SMS is automatically resent.

## First-boot AP configuration page

The separate provisioning image checks NVS namespace `msgflow_wifi`. If no saved SSID/password exists, it starts a WPA2 SoftAP named `MsgFlow-Setup-XXXX` (suffix derived from the AP MAC), permits one client, and serves the configuration page at `http://192.168.4.1/`. The page accepts a 1–32 byte SSID and an 8–63 byte WPA2-Personal password, stores both without logging them, commits NVS, and restarts. On the next boot the image uses those saved credentials for the existing STA/DHCP/DNS/HTTPS diagnostic. It does not initialize SIM800C or MQTT.

The setup AP password is a local, uncommitted Kconfig value and must be 8–63 characters. The wrapper below selects the dedicated ignored `sdkconfig.provisioning` file and avoids case-sensitive CMake flags in copied commands:

```powershell
.\provisioning.ps1 menuconfig
.\provisioning.ps1 build
.\provisioning.ps1 flash com5
```

Select `Component config` → `MsgFlow Wi-Fi diagnostics`, enable both Wi-Fi test and first-boot provisioning, and set `Setup AP password`. After boot, join the logged `MsgFlow-Setup-XXXX` network with that password and browse to `http://192.168.4.1`.

Security boundary: this is a lab/prototype implementation. WPA2 protects the local radio link, but the page itself is HTTP, saved credentials use ordinary (not encrypted) NVS, there is no captive-DNS redirect, scanning UI, setup timeout/button gate, CSRF/session protection, ownership claim or factory reset. It must not be presented as production onboarding. The production security gates in [device onboarding](../../docs/device-onboarding.md) remain mandatory.

## Diagnostic logging

Startup now reports each application diagnostic stage with ESP_LOGI/W/E and module tags: startup, chip, flash, memory, gpio, uart, sim800c, at, sim, registration, wifi and mqtt_tls. ESP-IDF's configured RTOS timestamp gives milliseconds since boot, not wall-clock time. INFO records progress/state; WARN records unknown readiness, timeouts and safety gates; ERROR records failed operations. Bootloader/SDK logs cover stages before app_main.

Read-only GPIO configuration snapshots for 25/26/27 report routing, input/output enable and pull configuration through the SDK dump, bracketed by timestamped gpio messages. The SDK's multiline dump itself is unprefixed. No pin mode, pull or output is changed in SAFE_BOOT; no input is enabled merely to read a voltage level. The dump does not establish physical wiring, voltage or board compatibility. Flash size is labeled configured/usable, not an independent fitted-capacity measurement. Memory logs show current free, minimum-ever free and largest internal allocation block.

Only an explicitly enabled loopback build logs UART driver installation, parameters, pin routing, flushing, transmit length, TX wait, bounded receive, byte counts, verification and cleanup errors. Test payload bytes are omitted. All original compile-time safety gates remain; compilation is not permission to flash/run it, especially while SIM800C is connected. UART1 modem/test initialization is distinct from the console UART initialized by ESP-IDF.

The production SIM800C driver and MQTT/TLS are not implemented. Wi-Fi exists only in the opt-in diagnostic images described above. SAFE_BOOT reports these capabilities as inactive and sends no AT commands. A separate finite modem diagnostic build can issue only `AT`, `ATI`, `AT+CPIN?`, `AT+CREG?`, and `AT+CSQ`; it is not linked into automatic production behavior. A second, explicitly selected one-shot image adds the first SMS transmission test described below.

## Staging device hello + MQTT connectivity check

The opt-in `sdkconfig.enrollment.defaults` image performs a finite HTTPS device hello and then runs the existing MQTT/TLS publish diagnostic. It uses the previously provisioned Wi-Fi credentials, validates server TLS with ESP-IDF's CA bundle, identifies the board by its Wi-Fi station MAC, and only reports whether the corresponding database device remains unclaimed or is already claimed. It does not claim ownership, subscribe to commands, send SMS, or start a background service. SAFE_BOOT is unchanged.

The bootstrap bearer is generated per prototype, stored only as a SHA-256 digest in `app.device_credentials`, is restricted to that device UID and expires quickly. Its hello operation is deliberately retryable until expiration so a dropped HTTPS response cannot strand the board. The token is passed via the local `MSGFLOW_DEVICE_BOOTSTRAP_TOKEN` build environment and written into an ignored generated header inside the build directory; do not share the build directory or firmware image. The endpoint accepts no modem commands and exposes no tenant data. The MQTT step still uses the existing staging diagnostic broker credential in ignored local `sdkconfig.mqtt`; it is not a per-device production identity.

The test procedure, result interpretation and production gaps are tracked in [device enrollment validation](../../docs/device-enrollment-validation.md). A successful hello proves TLS and possession of this temporary bootstrap only; a successful MQTT diagnostic proves the staging broker accepted one health publish. Neither enables customer SMS dispatch.

## Opt-in harmless MQTT device ping

An isolated `MSGFLOW_MQTT_DEVICE_PING_TEST` profile is available to validate the first inbound customer command without touching SIM800C. It derives the same `esp32-<station MAC>` identity as the HTTPS hello, subscribes only to `smsrelay/v1/devices/<uid>/commands`, accepts one version-1 `device.ping` command with a valid UUID and future expiry, and publishes `device.ping.result` with QoS 1 to the device event topic. It requires trusted time and WSS certificate validation. It does not initialize UART1, PWRKEY or the modem and cannot send SMS. The command is side-effect-free, so this one-shot diagnostic does not use the irreversible SMS journal.

Use the separate ignored `sdkconfig.device-ping` profile. The preparation script copies the existing MQTT configuration but does not print credentials. Replace its MQTT username/password with a unique per-device principal and ensure the broker ACL permits only that device's command subscription and event publication. The flash actions refuse to run while the profile still shares the MQTT diagnostic username or password:

```powershell
.\deviceping.ps1 prepare
notepad .\sdkconfig.device-ping
.\deviceping.ps1 build
```

Before a physical run, the server must have the unapplied customer worker migration, worker login and verified ACLs; the worker must be configured and running; the device must already be registered/claimed and online. To refresh backend presence in this one-shot image, enable the optional HTTPS enrollment setting and build with a valid short-lived `MSGFLOW_DEVICE_BOOTSTRAP_TOKEN` for this exact MAC-derived identity. That hello does not claim ownership or mint MQTT credentials. Do not use shared diagnostic credentials for a customer-device test.

Only after those server-side prerequisites are verified, flash with `.\deviceping.ps1 flash-monitor`. A device log `DEVICE_PING_PASS` requires the result publish PUBACK; it does not mean the backend received it. Confirm the matching `device.ping.result` event in the worker/backend logs. This profile is opt-in and was compiled locally, not flashed or physically tested. SAFE_BOOT and the existing diagnostic profile remain unchanged.

Future driver logging contract: allowlisted command labels (not full AT strings), transaction sequence, duration, byte counts, parsed OK/ERROR/CME/CMS numeric result and timeout stage only. Never dump raw modem responses/URCs, command parameters, SIM identifiers, phone numbers, SMS/PDU content, PINs, SSIDs/passwords, claim codes, tokens, private keys or MQTT payloads. Wi-Fi/MQTT/TLS adapters must log sanitized state/reason codes and validation outcomes at their actual event boundaries; failed or unattempted TLS must never be reported as authenticated. Do not enable verbose vendor transport logs without reviewing their secret exposure.

Hardware validation pending for this revision: run the AT diagnostic on the verified assembly and capture its sanitized result. Building the image does not prove UART or modem behavior. No image was flashed during implementation.

## Separate SIM800C AT diagnostic

Build from an activated ESP-IDF 5.5.2 PowerShell in this directory:

```powershell
python "$env:IDF_PATH/tools/idf.py" --no-ccache -B build-at '-DSDKCONFIG=sdkconfig.at' '-DSDKCONFIG_DEFAULTS=sdkconfig.defaults;sdkconfig.at.defaults' '-DIDF_TARGET=esp32' build
```

The dedicated preset enables `MSGFLOW_BOARD_CONFIRMED`, `MSGFLOW_MODEM_WIRING_VERIFIED`, and `MSGFLOW_AT_DIAGNOSTIC`. It leaves the modem-disconnected binary loopback disabled. The default `sdkconfig.defaults` leaves all hardware diagnostics disabled, so rebuilding `build-safe` preserves SAFE_BOOT.

The diagnostic configures UART1 on GPIO25 TX and GPIO26 RX at 9600 baud, 8N1, without flow control. It sends `AT`, `ATI`, `AT+CPIN?`, `AT+CREG?`, and `AT+CSQ` in that order. Ordinary commands have a two-second response window and at most three attempts. Registration accepts home (`1`) or roaming (`5`), stops immediately on denied (`3`), and polls other valid states up to six times with five-second intervals. A SIM state other than READY stops the test without entering a PIN. It stops on timeout, UART failure, malformed response, `ERROR`, `+CME ERROR`, or `+CMS ERROR`, then deletes the UART driver and resets GPIO25/26. It never toggles PWRKEY, resets the modem, sends SMS, changes modem settings, or starts background operation.

The diagnostic uses the shared UART1 transaction engine. Logs include ESP-IDF timestamps, allowlisted command labels, bounded attempts, terminal `OK`/modem errors, allowlisted CPIN state, parsed CREG state, and parsed CSQ RSSI/BER values. ATI text and unexpected lines are redacted. `AT_DIAGNOSTIC_PASS` means the SIM was ready, registration was home or roaming, and all five commands completed; it does not prove SMS service.

With the verified hardware powered and the modem started, flash and monitor COM5:

```powershell
python "$env:IDF_PATH/tools/idf.py" -B build-at -p COM5 flash monitor
```

Exit the monitor with `Ctrl+]`. To restore SAFE_BOOT, rebuild if needed and flash its separate output:

```powershell
idf.py --no-ccache -B build-safe -DIDF_TARGET=esp32 build
idf.py -B build-safe -p COM5 flash monitor
```

## One-shot Persian PDU SMS test

This is a manual Phase C engineering image, not production behavior. It retains the preflight AT/SIM/registration/signal checks, then uses SIM800C PDU mode (`AT+CMGF=0`) and UCS-2. The exact test text is 73 UCS-2 units and is encoded as two concatenated SMS-SUBMIT TPDUs (67 + 6 units). `AT+CMGS` receives the TPDU octet count excluding the SMSC-length octet. The firmware waits for the `>` prompt, writes the redacted PDU, sends Ctrl+Z once, then requires both `+CMGS: <reference>` and final `OK`. CMS/CME errors, malformed replies, UART errors and bounded prompt/result timeouts stop the sequence.

The image never logs the destination, message or PDU. It never retries a segment after Ctrl+Z. Before the test begins it writes a one-shot journal in NVS; immediately before Ctrl+Z it durably records the irreversible submission boundary. Any later boot refuses to transmit again, including after an uncertain result or reset. `MODEM_ACCEPTED` requires `+CMGS` and final `OK`; a definitive modem rejection and an uncertain result are reported separately. Do not erase NVS merely to repeat a test: review the journal/result and unknown-outcome risk first.

From an activated ESP-IDF 5.5.2 PowerShell, use these single-line commands. The destination is supplied only to the local build and must not be committed:

```powershell
$smsDestination = Read-Host "Authorized test destination (local only)"
python "$env:IDF_PATH/tools/idf.py" --no-ccache -B build-sms "-DSDKCONFIG=sdkconfig.sms" "-DSDKCONFIG_DEFAULTS=sdkconfig.defaults;sdkconfig.sms.defaults" "-DIDF_TARGET=esp32" "-DMSGFLOW_SMS_TEST_DESTINATION=$smsDestination" build
python "$env:IDF_PATH/tools/idf.py" --no-ccache -B build-sms -p COM5 flash monitor
```

Flashing the SMS image is the final authorization step: after boot and successful preflight it attempts the two-part message immediately. Use only the already verified GPIO25/GPIO26 assembly, powered SIM800C and authorized destination. Expected TPDU lengths for this fixed vector are 153 and 31 octets. `MODEM_ACCEPTED` means SIM800C returned `+CMGS` and `OK`; it does not prove handset receipt. Record physical receipt separately, including whether both parts were reassembled correctly. Restore SAFE_BOOT with the commands in the previous section after collecting the log.

## Flash capacity review — recommendation only

The user's updated SAFE_BOOT log detects 4096 KiB but reports a 2048 KiB image header. sdkconfig.defaults explicitly sets CONFIG_ESPTOOLPY_FLASHSIZE_2MB=y; current sdkconfig and safe generated configuration retain it. This was the conservative default for an unidentified board. Installed ESP-IDF 5.5.2 esp_flash_spi_init.c compares detected size with the header and limits the default chip's usable size to the header; esp_flash_get_size therefore returns 2097152 bytes. This is not evidence that half the flash is defective.

Recommend 4 MiB for this detected board: CONFIG_ESPTOOLPY_FLASHSIZE_4MB=y, retaining DIO/40 MHz. No configuration is changed here. Before a later deliberate change, record board identity and optionally corroborate capacity using esptool flash_id in a maintenance session (it can reset the board; do not run during modem activity). Use menuconfig > Serial flasher config > Flash size > 4 MB for the intended build config; synchronize sdkconfig.defaults for reproducibility. Changing defaults alone does not override existing sdkconfig. Rebuild and flash the consistent generated bootloader/application set in that later session and check the new boot log. Do not erase flash or manually patch headers to suppress the warning.

Capacity and partition layout are separate: the existing single app partition remains 1 MiB at 0x10000. Selecting 4 MiB does not enlarge it or add OTA slots. Preserve the current partition layout; later OTA/partition changes require a data-preservation review. The current 2 MiB image boots and can remain in use pending the deliberate change.

See the [gated first AT diagnostic procedure](../../hardware/prototype/esp32-sim800c.md#first-at-diagnostic--implemented-execution-pending). SAFE_BOOT is not an AT bridge.

## Repeated disconnect diagnosis and persistent-service flash — 2026-12-13

The live admin status showed the MQTT broker connected while the prototype was
offline; its last authenticated `device.online` event was stale. The active
serial command was the five-minute `build-paneltest` profile, while the
persistent `build-device-service` profile had not yet been flashed. This
explains the recurring disappearance after the bounded panel-test session; it
was not evidence of a broker outage. A long-running COM5 monitor was stopped to
release the serial port.

After confirming that the ignored device-service config uses a unique per-device
MQTT username and password, `deviceservice.ps1 flash-monitor` rebuilt and
flashed the ESP32-WROOM-32 on COM5. Bootloader, application, and partition table
flash writes passed esptool hash verification. The application is 0xf9af0
bytes, leaving 0x6510 bytes (about 2%) in the 1 MiB app partition. The monitor's
Windows console then hit a CP1252 Unicode output error after the successful
hard reset; the running image was independently confirmed by authenticated
`device.online` events at 15:09:48Z, 15:10:48Z, 15:11:48Z, and 15:15:49Z.
Presence stayed online for more than six minutes, beyond the panel's 90-second
stale threshold and the former five-minute profile window; the broker remained
connected. `deviceservice.ps1` now forces UTF-8 for IDF monitor output to avoid
the CP1252 forwarding failure. No SMS or MQTT command was sent during recovery.

This verifies the persistent profile and recurring heartbeat for more than six
minutes. A forced Wi-Fi/internet outage and long-duration soak test remain
unperformed; the image is still an engineering prototype without OTA rollback
and has only about 2% application-partition headroom.

## Persistent-service SMS preflight fix — 2026-12-13

The first persistent-service image could heartbeat normally but rejected every
SMS with `NOT_SUBMITTED / AT_PREFLIGHT_FAILED`. Its AT diagnostic compile guards
included the standalone AT/SMS and bounded MQTT SMS profiles, but omitted
`CONFIG_MSGFLOW_MQTT_DEVICE_SERVICE`. Consequently the service called an inert
stub returning `ESP_ERR_INVALID_STATE` before any modem UART traffic. A passing
standalone AT diagnostic did not test this service configuration. This finding
supersedes the earlier hypothesis of transient SIM/network readiness for these
attempts.

Both guards now include the persistent service while retaining the confirmed
ESP32 board and modem-wiring gates. `tests/test_firmware.py` compiles the real
sources under nine configurations: four active profiles, two SAFE_BOOT variants,
and the service with each required hardware gate absent. Before the fix the
service profile failed its readiness assertion; afterward all nine passed,
including no UART/GPIO activity for disabled or unverified profiles.

ESP-IDF 5.5.2 built the service application at `0xfa510` bytes (1,025,296 bytes),
leaving `0x5af0` bytes in the unchanged 1 MiB app partition. The corrected image
was flashed to COM5 with bootloader, application and partition-table hashes
verified; NVS, Wi-Fi settings and the command journal were preserved. One fresh
authorized request through the live admin send API passed AT/SIM/registration
checks (`CPIN=READY`, `CREG=1`, `CSQ=25,0`), submitted a single UCS-2 PDU with
TPDU length 83, and received `+CMGS` reference 103 and final `OK`. The result
was published and its server acknowledgement journaled. The operator separately
confirmed complete handset receipt. No failed or uncertain earlier request was
replayed. This verifies one real panel-to-handset send; it does not establish
long-duration reliability or retail readiness.

## Durable modem failure diagnostics — 2026-12-14

The persistent service records a fixed failure code in the existing NVS command
journal and publishes it as `sms.result.error_code`. The server retains it and
the admin panel displays a Persian/English explanation. Codes contain no phone
number, message, PDU, Wi-Fi secret, or device credential. The journal layout,
version and acknowledgement protocol are unchanged; old generic results remain
generic. Modem acceptance still requires both `+CMGS` and final `OK`, and does
not establish handset receipt.

| Code | Observed evidence |
| --- | --- |
| `MODEM_TIMEOUT_NO_CMGS` | Submission path timed out without a `+CMGS` reference. |
| `MODEM_TIMEOUT_FINAL_OK` | A `+CMGS` reference arrived, but final `OK` did not arrive before timeout. |
| `MODEM_OK_WITHOUT_CMGS` | Final `OK` arrived without the required reference. |
| `MODEM_RX_OVERFLOW` | The response exceeded the bounded parser capacity. |
| `MODEM_INVALID_RESPONSE` | The response violated the expected protocol. |
| `MODEM_IO_FAILURE` | An uncertain submission failed at the I/O layer. |
| `MODEM_PARTIAL_UNKNOWN` | At least one segment was accepted, but not all segment outcomes are confirmed. |
| `MODEM_CLEANUP_FAILED` | All segments were acknowledged but closing the modem session failed. |
| `MODEM_SEND_INTERRUPTED` | Recovery found a durable submission boundary without a final result; processing or final-result persistence was interrupted. |
| `MODEM_OUTCOME_UNKNOWN` | Legacy or otherwise unclassified uncertain outcome; no precise cause can be inferred. |

These are evidence categories, not diagnoses of the power supply, operator
network, wiring, or modem hardware. All uncertain outcomes retain the existing
no-resubmission behavior. The result timeout remains 60 seconds; the SIMCom
[SIM800 Series AT Command Manual V1.10](https://simcom.ee/documents/SIM800/SIM800%20Series_AT%20Command%20Manual_V1.10.pdf),
section 4.2.5, lists a 60-second maximum response time for `AT+CMGS`.

Verification: 64 Node tests and all nine host firmware configurations passed;
ESP-IDF 5.5.2 built `build-device-service` at `0xfa760` bytes with `0x58a0`
bytes remaining. The image was physically flashed to COM5 with hash checks;
subsequent heartbeats and journal recovery were observed. The partition table
and 2 MiB image-header configuration were preserved. No new SMS was initiated by
the agent to validate the diagnostics, and the original overnight fault was not
reproduced. See the [progress report](../../docs/progress.md#2026-12-14-overnight-send-failure-and-durable-modem-diagnostics)
for the separate submission interrupted during maintenance. Do not flash during
an active request; first prevent new submissions throughout the maintenance
window. An idle-status check alone does not prevent a new request racing a flash.
