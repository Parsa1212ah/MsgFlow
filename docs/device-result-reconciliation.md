# Device result reconciliation

Status: implemented and physically exercised on the one COM5 prototype. The
server switch is enabled for this prototype. The firmware remains a bounded
five-minute test image, not a production delivery guarantee.

## Why it is needed

The ESP32 durably journals a command before the SIM800C Ctrl+Z boundary and
stores a stable `event_id` and terminal modem outcome. It currently publishes
`sms.result` at MQTT QoS 1. A broker PUBACK proves broker acceptance only. If
the customer worker is unavailable, the broker disconnects, or power fails
between journal commit and worker persistence, the server may never record the
result. Repeating the SMS command is forbidden because the modem may already
have submitted the message. Repeating the **result event** is safe when its
event ID and payload remain identical and the server deduplicates it.

## Versioned exchange

1. Device commits `command_id`, `event_id`, phase and outcome to NVS before
   publishing any result. Submission evidence is retained across reboot.
2. Device publishes `sms.result` with the existing version-1 fields on its
   device-scoped event topic. A replay uses the same event ID and exact terminal
   status/error fields; it never calls `AT+CMGS` again.
3. Worker validates topic, tenant/device binding and event schema, then commits
   `device_events` and the eligible message status in one database transaction.
   A duplicate with the same event ID and payload is accepted idempotently;
   conflicting content is rejected and audited.
4. **Only after database commit**, worker publishes a versioned
   `sms.result.ack` containing `event_id` and `command_id` on that device's
   command topic. The ack carries no SMS body, recipient or secret. An ack for
   an already persisted duplicate is published again.
5. Device accepts the ack only from its authenticated broker connection and
   exact device topic, matching a journaled event and command. It commits an
   acknowledged marker to NVS. A broker PUBACK alone never retires the record.
6. On reboot/reconnect, device republishes unacknowledged results with bounded
   backoff and jitter, before admitting fresh SMS commands. An active modem
   operation must finish to a durable terminal/unknown result first. Results
   may replay; SMS submission may not.

```mermaid
sequenceDiagram
  participant D as ESP32 journal
  participant B as MQTT broker
  participant W as Customer worker / DB
  D->>D: Commit result with stable event_id
  D->>B: sms.result (QoS 1)
  B-->>D: PUBACK (broker only)
  B->>W: sms.result
  W->>W: Persist event + message status
  W->>B: sms.result.ack (same IDs)
  B->>D: sms.result.ack
  D->>D: Commit acknowledged marker
```

## Failure rules

| Failure | Required behavior |
| --- | --- |
| Reset after Ctrl+Z, before modem response | Journal stays `OUTCOME_UNKNOWN`; do not resend SMS; report unknown with stable event ID. |
| MQTT disconnect or PUBACK loss | Keep result unacknowledged and replay it; do not invoke SIM800C. |
| Worker DB commit succeeds, ack publish fails | Replay the same result; worker deduplicates and reissues the ack. |
| Ack arrives before or during modem work | Reject unknown ID; do not change submission phase. |
| Journal full or corrupt | Refuse new SMS commands, surface device health error, preserve evidence. Do not erase NVS. |
| Message expired after dispatch | Accept a later authenticated result for that command, resolving only cloud-generated `unknown` states; keep definitive modem outcomes immutable. |
| Customer factory reset / ownership transfer | Preserve or quarantine unresolved evidence until owner-scoped reconciliation; never expose old-tenant content to a new owner. |

The worker deduplicates `device_events` by `(device_id,event_id)`, permits late
results to resolve only cloud-generated uncertainty, commits before publishing
the application ack, and reacks an identical duplicate. Its
`SMSRELAY_RESULT_ACKS_ENABLED` setting defaults off in code and is enabled in
the prototype server environment. Host tests cover commit-before-ack, duplicate
reack, rejected-event suppression and ack-publish failure.

Firmware journal version 2 preserves the prior version-1 layout and entries,
adds a durable acknowledged phase, replays unacknowledged terminal results
without modem access, and retains them beyond command expiry. Only expired,
acknowledged records are pruned. If the journal fills or is corrupt, SMS
commands fail closed and evidence is not erased. The firmware waits for the
database ack before opening the SMS command gate after recovery. It also delays
`device.online` until journal recovery completes.

## Implementation and verification gates

1. Host fault tests: reset before/after Ctrl+Z, broker PUBACK with worker down,
   DB commit followed by ack loss, duplicate result, conflicting event ID,
   reconnect during multipart submission, full/corrupt journal.
2. Exercise an actual broker/network outage and power interruption with the
   new image; the current HIL run covered worker restart and device reboot.
3. If a separate SMS test is later needed, record modem acceptance and
   handset receipt independently. Do not send SMS to test result replay.

## Physical verification — 2026-12-13

The new panel-test image was built and flashed to COM5 with hash verification.
The server worker initially had result acknowledgements disabled. The device
replayed one pre-existing `MODEM_ACCEPTED` result from NVS; the worker recorded
the duplicate and published the application ack after database commit. Firmware
validated the command/event IDs, committed the acknowledged phase, and logged
`result_recovery=COMPLETE`. Its next replay returned `pending count=0`.

The worker was restarted with the prototype ack setting enabled. After a
controlled ESP32 reset, Wi-Fi, trusted time, certificate validation, WSS MQTT
and topic subscription passed; NVS reported `pending count=0`, then the device
announced online. No new SMS command was issued and no modem submission occurred
during this test. The MQTT worker/API services remained active.

The first panel image build was 0xf9f90 bytes; after delaying `device.online`
until recovery it is 0xf9fd0 bytes, leaving 0x6030 bytes (about 2%) in the
current 1 MiB app slot. It has no OTA layout and remains prototype-only.

No additional modem, MCU, router port forwarding or fixed public IP is needed.
The broker URI remains configurable and outbound over verified WSS/TLS at
`mqtt.smsrelay.ir`.
