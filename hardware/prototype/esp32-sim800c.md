# Phase A: ESP32 + SIM800C hardware interface

**Approved hardware (2026-12-01): existing ESP32 + SIM800C, ESP-IDF, home Wi-Fi uplink and outbound MQTT over TLS. No different MCU, Linux SBC or modem may be adopted without explicit user approval.** [Approval record](../../docs/decisions/README.md#adr-019-hardware-approval-and-provenance--accepted).

Revision 4, 2026-11-30. **Existing ESP32 board + SIM800C are the selected prototype.** Exact board/carrier identification and physical validation remain pending. This is a conditional signal-level wiring specification, not approval to connect unidentified header pins. No ESP32-C3/ESP8266 substitution.

Wiring clarification updated 2026-12-01. **This file is the single authoritative wiring document; no duplicate `docs/hardware-wiring.md` is needed.** Use “Conditional pin assignments” for connections, “Power and protection” for supplies, and “Inspection evidence required” before assembly. The user reports the assembly verified, and supplied UART/AT/SIM/registration results. Independent electrical measurements and exact board/carrier identification remain pending; these diagnostic results do not replace the power and level-compatibility gates below.

## Identification gate

Onboarding revision 5 adds a proposed RGB status LED (three current-limited channels/appropriate driver), dedicated debounced momentary Setup button, and durable public setup/private claim labels. No new GPIO assignments are approved until the exact board is identified. Do not repurpose EN/BOOT or modem GPIO25/26/27 blindly. See [LED/reset definitions and hardware requirements](../../docs/device-onboarding.md). These components and firmware remain unimplemented; Phase A wiring is unchanged.

Record ESP32 module marking, development-board revision/schematic, fitted flash/PSRAM, USB connector and power input; SIM800C carrier model/schematic, input rating, regulator, UART translator and PWRKEY circuitry; PSU output/current rating. A bare module's numbered pads are not a carrier's header numbers. Confirm no onboard device uses GPIO25/26/27. If the existing board is a different ESP32 family target, select its actual IDF target and revise the map; do not flash the classic `esp32` image blindly.

## Conditional pin assignments

For a **confirmed classic ESP32 board exposing these unused GPIOs**. GPIO25/26/27 below are the existing project proposal, not newly inferred assignments or confirmed header locations. Until inspection, leave inter-board wiring disconnected. `NC` below means no ESP32 interconnect is assigned; carrier-required pull resistors/straps still follow its schematic.

| Function | ESP32 GPIO | ESP32 pin name / role | SIM800C signal (header unresolved) | Direction | Voltage / domain | Required connection / components | Requirement and current status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| UART transmit | **25 proposed** | IO25, software-routed UART1 TX | RXD (modem input) | ESP → modem | ESP 3.3 V; bare modem approx. 2.8 V logic domain; carrier level unknown | IO25 → qualified down-translator input → modem RXD. Translator supply/enable and decoupling per selected part | Mandatory for AT; proposed only; no direct connection approved |
| UART receive | **26 proposed** | IO26, software-routed UART1 RX | TXD (modem output) | Modem → ESP | Bare modem logic → ESP 3.3 V input; validate thresholds, not nominal voltage alone | Modem TXD → qualified up-translator input → IO26. Existing onboard translation may change this | Mandatory for AT; proposed only |
| Signal reference | None | GND | GND | Common reference | 0 V | ESP GND → modem GND/common supply return; low-impedance reference, no series resistor | Mandatory; exact header pads unconfirmed |
| Modem supply + | **None** | Do not use any ESP GPIO/3V3 | Bare VBAT **or** documented carrier VIN | Dedicated PSU → modem | Bare: regulated 4.0 V target; carrier VIN unknown | PSU + → protection/regulation/decoupling → correct input; see power section | Mandatory; carrier input unresolved |
| Modem supply return | None | ESP GND joins reference only | Modem GND / supply return | Modem → PSU return | 0 V | Modem GND → dedicated PSU negative with short power-rated return; do not carry modem current through ESP board | Mandatory |
| ESP32 supply | None | Board USB connector, not GPIO | No modem power connection | Approved USB source → ESP board | Board-approved USB input, normally 5 V; MCU logic 3.3 V | Proper USB supply/cable; use board regulator; external VIN path requires schematic | Mandatory; exact board input/current rating pending |
| Power-on key | **27 proposed, future** | IO27 output to transistor driver | PWRKEY | ESP driver → modem active-low key | ESP 3.3 V controls isolated sink; modem-side pull-up is not an ESP output supply | IO27 → gate/base resistor → open-drain/open-collector transistor; pull-down keeps off; source/emitter → GND, drain/collector → PWRKEY. Parts/values TBD | Remote control optional if documented manual/auto-start exists; leave disconnected now |
| ESP hardware reset | Unassigned | EN / reset button (board-specific) | **No modem connection** | Local board control | ESP domain; not 5 V tolerant | Use existing board reset circuit; never join EN to PWRKEY or modem control | No new wire; not product factory reset |
| Modem reset header | Unassigned | NC | Any carrier label RST/RESET: **unidentified** | Unknown until schematic | Unknown | Do not assume SIM800-family reset pin equivalence; identify function/polarity/driver before use | Not used; leave unconnected pending carrier inspection |
| Modem operating status | Unassigned | NC / future input | STATUS, if exposed | Modem → future ESP input | Modem logic; carrier level unknown | Qualified input conditioning/translation if later used | Optional; no wire now |
| Network LED output | Unassigned | NC | NETLIGHT, if exposed | Modem → LED/driver | Output drive limits are not a power rail | Existing carrier indicator only; external LED needs vendor-specified resistor/driver | Optional; no ESP wire now |
| Ring/incoming indication | Unassigned | NC / future input | RI | Modem → future ESP input | Modem logic; validate carrier | Translation/input conditioning if later enabled | Optional; poll/URC design initially; no wire now |
| Hardware flow control | Unassigned | NC / future UART CTS and RTS | SIM800C UART1_RTS input; UART1_CTS output | Host RTS → modem RTS input; modem CTS output → host CTS | Modem/ESP logic boundary | Both translated connections and matching AT/firmware config required; carrier labels must be checked against DCE signal definitions | Optional future feature; disabled, no GPIO assignment |
| Carrier detect | Unassigned | NC / future input | DCD | Modem → host | Modem logic; carrier level unknown | Input conditioning if later used | Optional; no wire now |
| Sleep control | Unassigned | NC / future output | DTR | Host → modem | Modem logic input | Carrier-defined bias; translated output if sleep control is later adopted | Optional; no sleep behavior enabled; do not invent a pull-up/down |
| Logic reference output | None | **Not an ESP supply input** | VDD_EXT | Modem → approved low-load circuit only | Bare output approx. 2.8 V | Use only if an approved translator design requires it and load is within specification; never connect to ESP 3V3 | Optional; no wire in current plan |
| Analog/power monitoring | Unassigned | NC | ADC / other exposed monitor pads | Depends on pad | Must verify each pad's range | No guessed divider or direct VBAT-to-ADC wire | Optional; use external instruments in Phase A |
| Setup button / RGB LED | Unassigned | Product UX GPIOs TBD | No modem connection | Local input/outputs | ESP 3.3 V logic | Button bias/debounce/ESD; LED current resistors/driver selected after board inspection | Planned product hardware; not required for Phase A UART test |

All named modem signals above refer to functional nets, **not asserted carrier header pin numbers**. Mandatory power/UART paths cannot be converted into a final assembly drawing until the actual carrier input and logic levels are identified. The translator module/IC, enable wiring, decoupling and protection part values are unresolved design items, not optional omissions for a bare-module connection.

SIM_RST belongs to the SIM-card interface, not a modem reset input. SIM socket, RF antenna, audio, secondary UART/debug USB and unused module pads are carrier functions, not additional ESP32 wires in this plan. Do not connect any merely because a header exposes it.

GPIO numbers are signal labels, **not header positions**. GPIO16/17 were deliberately not selected because WROVER configurations can reserve them. Avoid boot straps, flash pins and console UART for modem wiring. Confirm the actual board before adopting this profile. [Espressif DevKitC reference](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html)

```text
PC USB ─────────────── ESP32 dev-board USB (board-approved power)
                          GPIO25 TX ──[3.3 V → modem logic translator]── RXD
                          GPIO26 RX ──[3.3 V ← modem logic translator]── TXD
                          GPIO27 ──[driver, future only]─────────────── PWRKEY
                          GND ──────────────────────┐
                                                   ├── common ground/reference
Dedicated modem supply ── protection/regulation ── SIM800C VBAT or carrier VIN
                    return ────────────────────────┘
SIM800C RF port ── matched GSM antenna; SIM socket ── test SIM
```

**Phase A UART test wiring is different:** disconnect modem and translator completely; jumper ESP32 GPIO25 directly to GPIO26. Do not run binary loopback into the modem. Default firmware touches neither pin.

Optional PWRKEY topology (design intent only; no approved transistor/resistor BOM yet):

```text
ESP IO27 -- resistor -- transistor gate/base
                         |             drain/collector -- modem PWRKEY
                     pull-down         source/emitter --- common GND
                         |
                     common GND
```

Do not install this before identifying whether the carrier already has a PWRKEY transistor/button circuit. The low pulse is a power-key action, not an unconditional reset; blindly repeating it may power the modem off.

## Power and protection

SIM800C's hardware guide specifies 3.4–4.4 V VBAT, 4.0 V nominal, transmit bursts up to 2 A, a 2.8 V VDD_EXT output and PWRKEY pulled low for at least one second. It provides 3.3 V UART interface reference circuits. Those are bare-module characteristics, not carrier input ratings. See sections 3.2, 4.1, 4.2, 4.5, 4.10–4.11 and 6.3 of [SIMCom SIM800C hardware design V1.05 (vendor document hosted by Waveshare)](https://files.waveshare.com/upload/f/fd/SIM800C_Hardware_Design_V1.05.pdf).

For direct VBAT bench supply, target regulated 4.0 V with >=2 A transient capacity and engineering margin (a properly regulated 3 A-capable supply is a reasonable starting point). Measure at the modem pads: remain within specified rail range during startup/registration; use scope capture, not only a multimeter. Do not connect 5 V to bare VBAT or source modem bursts from ESP32 3V3/USB-board regulator. Carrier VIN can differ; its schematic controls.

Use short, low-resistance power wires and adequate ground return; do not route modem current through thin signal jumpers or the MCU ground trace. Select low-ESR local bulk and ceramic decoupling from the modem/carrier reference design and measured transient response, checking regulator stability; a larger capacitor alone does not fix a weak supply. Fit current limiting/fuse, reverse-polarity protection and appropriately selected transient protection on external power. Measure output overshoot before connection. Enclosure, antenna/SIM ESD and thermal checks precede an unattended prototype.

Use a proper push-pull UART level converter/reference circuit with confirmed logic thresholds, direction and partial-power-down protection. Do not assume 3.3 V tolerance, use an arbitrary I2C level shifter, or power the modem from VDD_EXT. Verify translator supply requirements/loading and prevent backfeeding an unpowered side. An onboard translator must be identified before adding another. Manual PWRKEY or carrier auto-start is acceptable only per its documented design. Automatic GPIO PWRKEY timing is Phase B work.

ESP32 power: use the development board's approved USB input for initial diagnostics. Do not combine USB and external 5 V feeds without verifying its power-path circuit. Separate modem power with common ground is the initial arrangement; a shared wall supply requires a properly designed two-rail power system.

## Unsafe connections — do not make

- **5 V → ESP32 GPIO, RX, TX or EN:** not approved; a 5 V USB supply does not make GPIOs 5 V tolerant.
- **5 V → bare SIM800C VBAT**, or a guessed carrier VIN rating: may damage hardware. Do not confuse regulator input with module VBAT.
- **ESP32 GPIO/3V3 → modem VBAT:** unsuitable modem current source. Do not assume the ESP32 USB/5V header can supply modem bursts either.
- **Undersized supply/cable/current limit:** registration/transmission can brown out even if idle LEDs work. Validate >=2 A transient requirement at the modem rail; 3 A-rated source alone does not prove a good rail.
- **TX → TX / RX → RX:** normally wrong; output-to-output contention can occur. Translate ESP TX → modem RX and modem TX → ESP RX; verify carrier labels are from modem perspective.
- **Direct 3.3 V UART into an unidentified modem input**, generic divider in both directions, or arbitrary I2C level-shifter board: no guarantee of thresholds, direction or powered-off behavior.
- **Signal wires with no common ground**, or tying positive rails together to “share ground”: incorrect. Only verified return/reference nodes join in the initial separate-supply arrangement.
- **Driving PWRKEY high, tying it to EN, or leaving a transistor gate floating:** may cause backfeeding or unintended shutdown. Use a confirmed sink driver/manual circuit.
- **Live rewiring/SIM insertion without a documented hot-swap procedure**, or running the binary jumper test with SIM800C attached: disconnect power and modem as instructed.

## Inspection evidence required

Provide clear photos of **both sides** of the ESP32 board and SIM800C carrier, with all header labels readable, plus close-ups of:

1. ESP32 module shield marking (e.g. actual WROOM/WROVER/family designation), board name/revision, USB and power headers.
2. SIM800C module label, carrier name/revision, VIN/VBAT/GND/RXD/TXD/PWRKEY/RESET labels, regulator IC markings, switches and any level-shifter components.
3. Power adapter output label (volts/amps/polarity), any adjustable regulator/module markings and output setting, and the planned cable/connectors. A schematic/product link is especially useful.

Cover SIM identifiers, phone numbers, claim codes, Wi-Fi passwords and other secrets in photos. Need model/schematic facts, not private account data.

Unresolved: physical header positions; GPIO25/26/27 availability; carrier input voltage; UART levels/onboard conversion; translator part and component values; PWRKEY/RESET circuit/polarity; optional status/control exposure; PSU transient capability; LED/button GPIOs. Photos identify candidates, but electrical measurements and A1–A6 are still required before marking tested.

## UART contract for Phase B

UART1, 9600 baud initial candidate, 8 data bits, no parity, one stop bit; no flow control initially. This baud is configurable for the actual modem setting, not asserted as every module's default. During Phase B, bounded AT synchronization will detect configured/autobaud behavior, then use one known baud. Never spray binary traffic or unrestricted baud scans into an operating modem. RTS/CTS may be introduced only with verified wiring/firmware support.

Commands terminate CR; responses may arrive fragmented with CR/LF, echoes and unsolicited notifications. One owner/task serializes AT transactions; RX ring/events detect overflow and frame errors, never silently drop data. UART timeouts are bounded. Console and modem logs are separate; raw replies that may expose identifiers/message content are not logged. IDF 5.5.2 UART API and component headers in the installed SDK are the implementation baseline; [UART documentation](https://docs.espressif.com/projects/esp-idf/en/v5.5.2/esp32/api-reference/peripherals/uart.html).

## Phase A physical acceptance record

User-provided 2026-12-01 output confirms the updated SAFE_BOOT image completed on a dual-core ESP32 revision 1.0, with 4 MiB detected/2 MiB configured flash and loopback disabled. This is partial A3 evidence only. Board/carrier identification, electrical checks, loopback, modem power/UART and repeatability remain pending.

| ID | Procedure | Required evidence |
| --- | --- | --- |
| A1 | Identify both boards and PSU; inspect carrier regulator/translator | Model/schematic/revision, rail and GPIO map signed off |
| A2 | With power off, continuity/polarity/short checks; supplies disconnected from each other | Checked wiring record; no accidental VBAT/3V3/5V short |
| A3 | Power ESP32 alone; identify chip/flash before flash; run safe image | Console IDF/chip/flash/reset/heap, no unintended UART/PWRKEY toggles |
| A4 | Modem disconnected; jumper GPIO25→26, run opt-in image | UART_LOOPBACK_PASS; remove jumper produces bounded FAIL, not a hang |
| A5 | Validate modem rail and translator separately, then verified modem power-on with antenna | Startup/registration scope traces; no rail violation/backfeeding/ESP brownout |
| A6 | Restore safe image; power-cycle/reboot ten times | Stable boot/reset record; wiring and test results reviewed |

Use only your own test hardware/SIM. No SMS transmission is part of Phase A. AT-driven registration, SMS and cloud tests belong to later gates. If A5 requires a diagnostic modem harness that does not yet exist, retain it as pending rather than proceeding to Phase B claiming A is complete.

Record date/operator/module firmware (when obtainable), instrument settings, observations and pass/fail per item in a new evidence file with secrets/phone numbers removed. Only the user-supplied safe-boot output is recorded runtime evidence; no modem or loopback test evidence has been supplied. Final exact header-level wiring cannot be issued until A1 resolves the unknown hardware.

## First AT diagnostic — implemented, execution pending

Code review: UART_NUM_1, GPIO25 TX, GPIO26 RX, 9600 baud, 8N1, no flow control are configured only inside the gated binary loopback. GPIO27 is reserved, not driven. UART0 GPIO1/3 is the console. SAFE_BOOT does not initialize UART1; typing AT into idf_monitor does not forward it to SIM800C. Keep the existing default test gates disabled. Never run the binary loopback with SIM800C attached or assert MODEM_DISCONNECTED when that is false.

The user reports that the ESP32/SIM800C wiring and power supply have been verified and tested. This authorizes preparation of the diagnostic build; repository maintainers have not independently inspected or measured the assembly.

1. Before flashing, recheck actual board/carrier labels, GPIO availability, supply input rating, UART levels/translator and PWRKEY circuitry against the conditional wiring table above.
2. With power off, remove the GPIO25-to-GPIO26 jumper. Wire GPIO25 through qualified translation to modem RXD; modem TXD through qualified translation to GPIO26; connect common ground. Leave GPIO27 disconnected. Check continuity/polarity/shorts.
3. Independently validate supply and translator, including overshoot, burst-current droop, thresholds and either-side-unpowered backfeeding. Fit the appropriate GSM antenna before modem startup; do not route modem supply current through ESP32.
4. Use the carrier's documented power button/start circuit. For confirmed bare PWRKEY only, sink to GND for at least one second then release; do not connect 3.3 V or hold low permanently. Do not repeatedly toggle power. LEDs do not prove registration.
5. Build the separate `sdkconfig.at.defaults` diagnostic described in `firmware/esp32/README.md`. It uses UART1 GPIO25/26, 9600 8N1 and no flow control. Do not use the binary loopback image with the modem attached.
6. After modem startup, send uppercase AT followed by CR (AT\r). Proposed diagnostic policy: wait up to 2 seconds per attempt, no more than three attempts with pauses. This is not a universal modem startup deadline. Parse complete OK/ERROR lines separately from echo/URCs. Stop on exhausted attempts; inspect power/startup, crossing, baud and levels instead of retrying or power-cycling indefinitely.
7. Record sanitized attempt count, elapsed time, UART errors and parsed result, never raw replies/URCs. The diagnostic now checks SIM readiness, bounded network registration and signal status separately. Never submit a PIN automatically or log identifiers/location fields. A final PASS still does not prove SMS transmission or reception.

The diagnostic is opt-in and separate from SAFE_BOOT. Its firmware build passed, but no image was flashed and no UART response was observed during implementation. Physical AT communication remains unverified until the user runs it and supplies the monitor output.

## Two external status LEDs for the persistent device service

These are separate from the proposed onboarding RGB indicator and modem NETLIGHT.
Check the board labels and confirm both pins are free before wiring with power off.
Use one 470 ohm resistor per low-current LED. The long lead is usually the anode.

    GPIO18 (IO18) -- 470 ohm -- green LED anode (+) -> cathode (-) -- ESP32 GND
    GPIO19 (IO19) -- 470 ohm -- amber LED anode (+) -> cathode (-) -- ESP32 GND

Both outputs are active high at 3.3 V. Never connect them to 5 V or modem VBAT.
Only the device-service build drives them. SAFE_BOOT leaves them untouched.
Green indicates a station IP address. Amber requires green, a command subscription
and a broker acknowledgement for a heartbeat within 90 seconds. It does not
confirm cellular service, SMS delivery or database health.

Bench test pending. Check both off without Wi-Fi, green alone with local Wi-Fi
and broker unreachable, both on after broker acknowledgement, then disconnect
the router and verify both clear and recover. Do not send an SMS for this test.
