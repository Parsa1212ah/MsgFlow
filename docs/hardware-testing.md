# ESP-SIM hardware testing

ESP-SIM is the RelayNode Communication project. Firmware and history remain in
MsgFlow. Parent domain: `relaynode.ir`; project subdomain: `MsgFlow.relaynode.ir`.
No DNS or infrastructure setup is part of this test.

## Baseline and prerequisites

Approved: existing classic ESP32 + SIM800C, ESP-IDF 5.5.2, UART1 at 9600 8N1,
no flow control. Wi-Fi and MQTT over TLS remain planned and unimplemented.
Use the [authoritative wiring and power table](../hardware/prototype/esp32-sim800c.md#conditional-pin-assignments):
GPIO25 TX to modem RXD, GPIO26 RX from modem TXD, qualified logic-level
translation and common ground. Use the documented carrier-compatible modem
supply, not ESP32 3V3. GPIO27 PWRKEY is future/unimplemented; use the verified
carrier's existing manual/auto-start procedure. No new pin or power assignments.
Confirm board/carrier markings, supply rating, antenna, SIM and wiring before
powering. Prior successful AT traffic does not establish rail/transient safety.

Recorded user evidence (2026-12-01): safe ESP32 startup, UART1 communication,
AT and ATI passed; SIM READY; home registration; CSQ 30,0 in the diagnostic
and RSSI 31 in later SMS preflight. The first SMS image crashed in NVS startup
before submission. Commit 9e6d5c0 fixed its large stack workspace; the corrected
physical run remains pending. These are previous results, not this revision's
hardware acceptance. See [progress](progress.md).

## Setup, build, flash and monitor

Install/activate ESP-IDF 5.5.2 with ESP32 tools. In the installed Windows setup:

```powershell
$env:IDF_TOOLS_PATH = 'C:\Espressif'
. 'C:\Espressif\frameworks\esp-idf-v5.5.2\export.ps1'
Set-Location 'C:\Users\Parsa_0303\Documents\ChatGPT\MsgFlow\firmware\esp32'
python "$env:IDF_PATH/tools/idf.py" --version
$port = Read-Host 'Confirmed ESP32 serial port (previously COM5)'
python "$env:IDF_PATH/tools/idf.py" --no-ccache -B build-safe '-DIDF_TARGET=esp32' build
python "$env:IDF_PATH/tools/idf.py" -B build-safe -p $port flash monitor
```

Exit monitoring with Ctrl+]. Flash only after confirming the port and assembly.
Do not erase flash/NVS or write eFuses. The existing 2 MiB configuration and
1 MiB application partition are retained; the recorded 4 MiB detection warning
does not authorize a flash-layout change. SAFE_BOOT must have all diagnostics
disabled; a reused sdkconfig can override defaults, so check the generated
configuration and SAFE_BOOT marker before proceeding.

Build the separate AT image; it performs a finite read-only command sequence:

```powershell
python "$env:IDF_PATH/tools/idf.py" --no-ccache -B build-at '-DSDKCONFIG=sdkconfig.at' '-DSDKCONFIG_DEFAULTS=sdkconfig.defaults;sdkconfig.at.defaults' '-DIDF_TARGET=esp32' build
python "$env:IDF_PATH/tools/idf.py" -B build-at -p $port flash monitor
```

For a separately authorized send, enter a real destination locally. Never use
test fixtures as destinations. Flashing this image starts the one-shot test
after successful preflight; it is not an interactive AT bridge.

```powershell
$smsDestination = Read-Host 'Authorized SMS test destination (local only)'
python "$env:IDF_PATH/tools/idf.py" --no-ccache -B build-sms '-DSDKCONFIG=sdkconfig.sms' '-DSDKCONFIG_DEFAULTS=sdkconfig.defaults;sdkconfig.sms.defaults' '-DIDF_TARGET=esp32' "-DMSGFLOW_SMS_TEST_DESTINATION=$smsDestination" build
python "$env:IDF_PATH/tools/idf.py" -B build-sms -p $port flash monitor
```

The destination is embedded in the local image/CMake cache. Keep build outputs
private and ignored. Restore SAFE_BOOT after collecting results:

```powershell
python "$env:IDF_PATH/tools/idf.py" -B build-safe -p $port flash monitor
```

## Bench checklist

| Step | Procedure and expected evidence | Current status |
| --- | --- | --- |
| 1. ESP32 startup | Capture chip/reset/flash/heap and SAFE_BOOT marker; no panic/brownout or UART1 activity. | Previous startup confirmed; repeat pending. |
| 2. Modem startup | Power/start the verified carrier; record rail stability and antenna/SIM readiness. Firmware does not control PWRKEY. | Independent electrical qualification pending. |
| 3. UART and identification | AT image sends `AT`, then `ATI`; require final OK. Identification stays redacted. | Previously passed; revised image pending. |
| 4. SIM detection | `AT+CPIN?` must return READY and OK; missing/PIN/PUK states fail without automatic PIN entry. | Previously READY; negative tests pending. |
| 5. Registration | `AT+CREG?`: home (1) or roaming (5) accepted. Denied (3) stops; other valid states poll at most six times, with five-second waits between completed nonregistered responses. | Previous home registration; recovery scenarios pending. |
| 6. Signal | `AT+CSQ` must include valid RSSI (0–31 or 99) and BER (0–7 or 99), then OK. 99 means unknown, not measured good signal. Missing/malformed response fails. | Previous values recorded above; revised validation pending. |
| 7. SMS send/handset receive | Preflight passes, journal commits, then CMGF=0 and two PDU segments. Require CMGS and OK for each (TPDU lengths 153 and 31). Independently inspect handset for the complete reassembled Persian text and record time/part count. | Physical submission and receipt pending. Modem acceptance alone is insufficient. |
| 8. Inbound SMS to SIM800C | Firmware has no receive handler or interactive AT bridge. Do not mark receive support passed or type modem commands into the ESP32 log console. | Blocked pending receive implementation or a separately reviewed manual modem procedure. |
| 9. Error/recovery | Test modem-unavailable timeout and non-ready SIM using powered-off setup changes. Preserve logs, restore verified setup and SAFE_BOOT. After a consumed SMS attempt, reboot must refuse resend; never erase the journal merely to repeat. | Manual negative/reboot tests pending. |

Ordinary diagnostic commands use up to three attempts with two-second RX
windows and a one-second TX-completion wait. Registration has six attempts.
SMS prompt wait is five seconds; submission result wait is 60 seconds per
segment. Errors stop the sequence. After Ctrl+Z, an uncertain result must
remain UNKNOWN and must not be retried automatically. Do not deliberately
interrupt a live SMS to test recovery until duplicate/outcome risks are reviewed.

## Known limitations and evidence record

- This is a bounded diagnostic, not a production AT engine. Unsolicited modem
  traffic, UART framing/overflow detection and sustained recovery need later
  qualification. The current registration parser is permissive about trailing
  fields; registration logs alone are not complete modem-protocol validation.
- Inbound SMS, Wi-Fi, MQTT/TLS, provisioning and backend remain unimplemented.
- Exact board/carrier/translator details and electrical qualification remain
  open. Do not infer completion of a hardware phase from a successful build.
- Record commit, IDF version, selected build, board/carrier, power measurements,
  sanitized serial output, expected/observed result and PASS/FAIL/PENDING for
  each step. No phone numbers, identifiers, PDU payloads or credentials in logs
  committed to GitHub.
- A literal destination was present in earlier commits. Current documentation
  uses local input and tests use synthetic fixtures. History is preserved;
  removing historical personal data requires separate approval and coordination.

Run the existing software suite from the repository root with `npm test`.
Software/build checks do not substitute for any pending bench test above.

For host C regression tests, open an x64 Visual Studio Developer shell and run
`python tests/test_firmware.py` from the repository root. This compiles the
actual UART/diagnostic C implementation against deterministic mock responses;
it does not communicate with a board. Requires Python and MSVC `cl.exe`.

## Software verification for this preparation

2026-12-01: 11/11 Node tests and 19 host C scenarios passed. ESP-IDF 5.5.2
SAFE_BOOT, AT, SMS and loopback builds all completed; application sizes were
0x23380, 0x32810, 0x38c10 and 0x2a660 bytes respectively, within the unchanged
1 MiB app partition. Generated safety gates were checked for each image.
The SMS compile check used a synthetic destination: rebuild with an authorized
destination before any SMS flash. No board was flashed or physically tested.
