# ESP32 firmware readiness — 2026-12-12

## Current status

MsgFlow has a buildable ESP-IDF 5.5.2 firmware base for the approved ESP32 + SIM800C prototype. It is **not yet production-complete**. SAFE_BOOT remains the default configuration; the physical board currently has the opt-in MQTT diagnostic image loaded at the user's request. The modem and SMS paths remain opt-in engineering profiles, and the cloud path is still a one-shot staging diagnostic.

## Implemented in this update

- Added one shared bounded SIM800C AT transaction engine in `firmware/esp32/components/board_support/sim800c_at_engine.c`. It owns UART1, serializes modem sessions, handles fragmented lines and the `>` prompt, recognizes `OK`/`ERROR`/`+CME ERROR`/`+CMS ERROR`, exposes sanitized response callbacks, and parses the `+CMGS` reference plus final `OK`.
- Routed the AT diagnostic and one-shot PDU SMS path through that engine instead of maintaining separate UART response parsers. The exact `AT` command is valid; command labels and raw modem output are kept out of logs.
- Holds the modem session lock across a multipart submission. The NVS journal is committed at the irreversible boundary before the firmware attempts Ctrl+Z. A reboot or uncertain UART result therefore cannot cause an automatic SMS retry.
- Distinguishes `MODEM_ACCEPTED`, `MODEM_REJECTED`, and `OUTCOME_UNKNOWN` in the panel test result path. Modem acceptance remains separate from handset receipt.
- Added host-mock transaction scenarios for AT, the CMGS prompt, successful `+CMGS`/`OK`, definitive modem rejection, missing `+CMGS`, and a failed journal boundary. These do not simulate RF, real UART electrical behavior, SIM registration, or SMS delivery.

Existing number normalization, UCS-2 PDU segmentation, SAFE_BOOT diagnostics, and one-shot journal behavior were retained. No modem reset, PWRKEY control, automatic boot-time SMS, or production command processor was added.

## Verification observed

- ESP-IDF 5.5.2 `build-safe`: passed; 1 MiB app slot has 84% free.
- ESP-IDF 5.5.2 `build-at`: passed; 1 MiB app slot has 78% free.
- ESP-IDF 5.5.2 `build-sms`: passed; 1 MiB app slot has 76% free.
- ESP-IDF 5.5.2 `build-paneltest`: passed, but the image leaves only 3% of the current 1 MiB app partition free.
- `npm test`: 32 passed, 0 failed.
- `tests/test_firmware.py`: passed its host-mock UART/AT transaction cases. No physical hardware was involved.
- Physical COM5 read-only AT diagnostic on the refactored shared engine: `AT` returned OK, `AT+CPIN?` reported READY, `AT+CREG?` reported home registration (`stat=1`), `AT+CSQ` reported `rssi=15, ber=0`, and the diagnostic ended with `AT_DIAGNOSTIC_PASS`. The `ATI` identification was redacted. This verifies the bounded UART transaction path and current SIM/network readiness, not SMS delivery.
- Restored and observed the `build-safe` image on COM5 after the AT diagnostic. Captured SAFE_BOOT logs confirmed no UART/modem/network initialization and no hardware pin writes. The board output reported 4 MiB detected flash while the image remains configured for 2 MiB; no flash-size or partition setting was changed.
- Added a privacy-preserving directed scan to the MQTT diagnostic: it compares only the saved SSID, reports match count/RSSI, and never logs the SSID or unrelated nearby networks. `build-mqtt` passed at 960,048 bytes, leaving 8% in the current 1 MiB app slot.
- Physical MQTT diagnostic attempt on COM5 loaded Wi-Fi credentials from NVS, found zero matching APs, then reported disconnect reason 201 (`NO_AP_FOUND`) and timed out after about 30 seconds. The failure occurred before trusted-time sync, DNS, TLS, or MQTT. Wi-Fi credentials were not erased or changed. The MQTT diagnostic image remains on the board; SAFE_BOOT was not flashed back per the user's latest instruction.

The current-engine AT path has been physically exercised. The latest Wi-Fi/MQTT HIL attempt was blocked before internet access because the saved network was not visible; it does not prove DNS/TLS/MQTT failure. No SMS was transmitted with the refactored engine. The earlier user-confirmed SMS receipt applies to the previous firmware run, not to this engine build; current-engine SMS acceptance and handset delivery remain unverified.

## Production blockers

1. **Cloud identity and command contract:** the repository's existing enrollment endpoint is a prototype hello check. Production per-device credentials, broker ACL issuance/rotation/revocation, tenant binding, durable command publication, and the matching firmware command/result schema are not implemented end to end. The staging SMS profile uses diagnostic topics and shared staging credentials. It must not be presented as production authentication or tenant isolation.
2. **Provisioning security:** current Wi-Fi setup is a lab SoftAP/HTTP flow and stores Wi-Fi credentials in ordinary NVS. A production onboarding build needs the approved device-claiming process, protected storage, physical-presence rules, and lifecycle handling.
3. **Flash and OTA layout:** prior board output detected 4 MiB physical flash, while the firmware image header is configured for 2 MiB. The current partition table still has one 1 MiB factory app and no OTA slots. The panel test image nearly fills that app partition. Do not enable OTA or change the flash-size setting until the exact board/flash is reverified and a data-preserving 4 MiB partition plan is reviewed.
4. **SIM800 receive and lifecycle path:** the shared engine currently collects recognized URCs only while a transaction is being read. There is no continuous RX worker, production modem state machine, durable inbound-SMS processing, or cloud acknowledgement/reconciliation for SIM-stored messages.
5. **Hardware validation:** the shared AT engine passed a bounded read-only diagnostic on COM5. Wi-Fi scan found no visible matching AP in the latest attempt; the board currently retains the opt-in MQTT diagnostic image. The prior physical SMS receipt does not verify this new common-engine SMS path. The exact board/carrier markings, safe 4 MiB partition/OTA capacity, and current-engine SMS handset delivery still require recorded evidence.

## Next milestones

1. Make the saved 2.4 GHz Wi-Fi AP available or use the existing provisioning flow to configure an available network; rerun the MQTT diagnostic only after the target AP is visible. No credential erase or flash-size change is needed for this retry.
2. Run one authorized PDU SMS test using the current engine build; record modem result and separately confirm handset delivery and multipart reassembly. Preserve the existing one-shot NVS journal; do not erase it to repeat an uncertain test.
3. Agree and implement a versioned backend/device contract for device credentials, tenant-scoped command and result topics, command expiry, deduplication, and status reconciliation. Until the broker and API provide unique device identities and ACLs, keep SMS dispatch out of the production runtime.
4. Implement a continuous modem RX/URC task, typed SIM800C state machine, and durable inbound/outbound SMS journal against that contract; add host fault-injection tests around reset and reconnect boundaries.
5. Review the 4 MiB partition table and boot rollback plan, then implement signed OTA only after sufficient app slots and persistent journal capacity are proven.
6. Replace lab Wi-Fi provisioning with the approved secure browser onboarding design and test Wi-Fi loss, DNS loss, broker loss, power interruption, reset, and credential rotation.

The protocol/server, physical flash configuration, and production credential lifecycle are external dependencies. Until these gates are closed, the deliverable is an engineering prototype firmware foundation, not a finished production device image.
