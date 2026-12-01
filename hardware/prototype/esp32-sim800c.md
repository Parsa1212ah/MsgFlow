# Phase A: ESP32 + SIM800C hardware interface

Revision 4, 2026-11-30. **Existing ESP32 board + SIM800C are the selected prototype.** Exact board/carrier identification and physical validation remain pending. This is a conditional signal-level wiring specification, not approval to connect unidentified header pins. No ESP32-C3/ESP8266 substitution.

## Identification gate

Onboarding revision 5 adds a proposed RGB status LED (three current-limited channels/appropriate driver), dedicated debounced momentary Setup button, and durable public setup/private claim labels. No new GPIO assignments are approved until the exact board is identified. Do not repurpose EN/BOOT or modem GPIO25/26/27 blindly. See [LED/reset definitions and hardware requirements](../../docs/device-onboarding.md). These components and firmware remain unimplemented; Phase A wiring is unchanged.

Record ESP32 module marking, development-board revision/schematic, fitted flash/PSRAM, USB connector and power input; SIM800C carrier model/schematic, input rating, regulator, UART translator and PWRKEY circuitry; PSU output/current rating. A bare module's numbered pads are not a carrier's header numbers. Confirm no onboard device uses GPIO25/26/27. If the existing board is a different ESP32 family target, select its actual IDF target and revise the map; do not flash the classic `esp32` image blindly.

## Conditional pin assignments

For a **confirmed classic ESP32 board exposing these unused GPIOs**:

| Function | ESP32 signal | SIM800C signal / connection | Phase A behavior |
| --- | --- | --- | --- |
| Console/programming | Existing USB/UART0 | No modem connection | Diagnostics only |
| Modem UART TX | UART1 routed to GPIO25 | Level converter → RXD | Untouched by default |
| Modem UART RX | UART1 routed to GPIO26 | Level converter ← TXD | Untouched by default |
| PWRKEY control, future | GPIO27 → gate/base resistor, pull-down | Open-drain transistor pulls PWRKEY low; never drives high | Not implemented; leave disconnected |
| Signal ground | GND | Common signal reference to modem supply return | Required once wired |
| Modem power | No ESP32 power pin | Dedicated regulated supply → verified carrier input or bare VBAT | Independently validated |
| RTS/CTS, DTR, RI | Not assigned | Follow carrier/module unused-pin guidance | No sleep/flow-control assumption |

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

## Power and protection

SIM800C's hardware guide specifies 3.4–4.4 V VBAT, 4.0 V nominal, transmit bursts up to 2 A, a 2.8 V VDD_EXT output and PWRKEY pulled low for at least one second. It provides 3.3 V UART interface reference circuits. Those are bare-module characteristics, not carrier input ratings. [SIMCom SIM800C hardware design V1.05](https://simcom.ee/documents/SIM800C/SIM800C_Hardware_Design_V1.05.pdf)

For direct VBAT bench supply, target regulated 4.0 V with >=2 A transient capacity and engineering margin (a properly regulated 3 A-capable supply is a reasonable starting point). Measure at the modem pads: remain within specified rail range during startup/registration; use scope capture, not only a multimeter. Do not connect 5 V to bare VBAT or source modem bursts from ESP32 3V3/USB-board regulator. Carrier VIN can differ; its schematic controls.

Use short, low-resistance power wires and adequate ground return; do not route modem current through thin signal jumpers or the MCU ground trace. Select low-ESR local bulk and ceramic decoupling from the modem/carrier reference design and measured transient response, checking regulator stability; a larger capacitor alone does not fix a weak supply. Fit current limiting/fuse, reverse-polarity protection and appropriately selected transient protection on external power. Measure output overshoot before connection. Enclosure, antenna/SIM ESD and thermal checks precede an unattended prototype.

Use a proper push-pull UART level converter/reference circuit with confirmed logic thresholds, direction and partial-power-down protection. Do not assume 3.3 V tolerance, use an arbitrary I2C level shifter, or power the modem from VDD_EXT. Verify translator supply requirements/loading and prevent backfeeding an unpowered side. An onboard translator must be identified before adding another. Manual PWRKEY or carrier auto-start is acceptable only per its documented design. Automatic GPIO PWRKEY timing is Phase B work.

ESP32 power: use the development board's approved USB input for initial diagnostics. Do not combine USB and external 5 V feeds without verifying its power-path circuit. Separate modem power with common ground is the initial arrangement; a shared wall supply requires a properly designed two-rail power system.

## UART contract for Phase B

UART1, 9600 baud initial candidate, 8 data bits, no parity, one stop bit; no flow control initially. This baud is configurable for the actual modem setting, not asserted as every module's default. During Phase B, bounded AT synchronization will detect configured/autobaud behavior, then use one known baud. Never spray binary traffic or unrestricted baud scans into an operating modem. RTS/CTS may be introduced only with verified wiring/firmware support.

Commands terminate CR; responses may arrive fragmented with CR/LF, echoes and unsolicited notifications. One owner/task serializes AT transactions; RX ring/events detect overflow and frame errors, never silently drop data. UART timeouts are bounded. Console and modem logs are separate; raw replies that may expose identifiers/message content are not logged. IDF 5.5.2 UART API and component headers in the installed SDK are the implementation baseline; [UART documentation](https://docs.espressif.com/projects/esp-idf/en/v5.5.2/esp32/api-reference/peripherals/uart.html).

## Phase A physical acceptance record

All entries are **NOT RUN / PENDING**, not inferred from a compile or the user's prior SIM800 success.

| ID | Procedure | Required evidence |
| --- | --- | --- |
| A1 | Identify both boards and PSU; inspect carrier regulator/translator | Model/schematic/revision, rail and GPIO map signed off |
| A2 | With power off, continuity/polarity/short checks; supplies disconnected from each other | Checked wiring record; no accidental VBAT/3V3/5V short |
| A3 | Power ESP32 alone; identify chip/flash before flash; run safe image | Console IDF/chip/flash/reset/heap, no unintended UART/PWRKEY toggles |
| A4 | Modem disconnected; jumper GPIO25→26, run opt-in image | UART_LOOPBACK_PASS; remove jumper produces bounded FAIL, not a hang |
| A5 | Validate modem rail and translator separately, then verified modem power-on with antenna | Startup/registration scope traces; no rail violation/backfeeding/ESP brownout |
| A6 | Restore safe image; power-cycle/reboot ten times | Stable boot/reset record; wiring and test results reviewed |

Use only your own test hardware/SIM. No SMS transmission is part of Phase A. AT-driven registration, SMS and cloud tests belong to later gates. If A5 requires a diagnostic modem harness that does not yet exist, retain it as pending rather than proceeding to Phase B claiming A is complete.

Record date/operator/module firmware (when obtainable), instrument settings, observations and pass/fail per item in a new evidence file with secrets/phone numbers removed. This session supplies no physical evidence. Final exact header-level wiring cannot be issued until A1 resolves the unknown hardware.
