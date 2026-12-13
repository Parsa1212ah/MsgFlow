# Device result reconciliation contract (planned)

Status: design for the next firmware/cloud reliability milestone. The current
five-minute ESP32 panel-test image does **not** implement this acknowledgement
contract. It must not be presented as a production delivery guarantee.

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

The current worker already deduplicates `device_events` by `(device_id,
event_id)` and now resolves a late result after `BROKER_ACK_UNKNOWN` or
`COMMAND_EXPIRED_AFTER_DISPATCH`. An ack publisher has been implemented behind
the default-off `SMSRELAY_RESULT_ACKS_ENABLED` switch and host-tested. It must
remain disabled until the ESP32 validates/commits acks and replays journaled
results; the server has not been configured to emit acks.
The current firmware prunes journal entries by command expiry; this must change
before result replay is enabled. Retain unacknowledged results through expiry,
bound storage/flash wear, and refuse new SMS rather than discarding evidence
when capacity is exhausted. Acknowledged records need a separate retention
period for duplicate-command suppression.

## Implementation and verification gates

1. Validate the staged `sms.result.ack` schema and broker ACL against the real
   device. Host tests already cover commit-before-ack, duplicate reack and
   rejected-event suppression. Keep the server flag off until firmware is ready.
2. Add a data-preserving NVS journal migration for acknowledgement state and
   retention. Preserve existing prototype entries; fail closed on corruption.
3. Add a dedicated result publisher in firmware, separate from SIM800C/AT.
   Serialize publish/ack handling across reconnect and an active SMS worker.
4. Host fault tests: reset before/after Ctrl+Z, broker PUBACK with worker down,
   DB commit followed by ack loss, duplicate result, conflicting event ID,
   reconnect during multipart submission, full/corrupt journal.
5. Physical test on ESP32 + SIM800C: use `device.ping` and an already journaled
   result to prove recovery first. One separately authorized new SMS can then
   validate the end-to-end status path. Record modem acceptance and handset
   receipt separately; do not use repeated SMS as a reconnection probe.

No additional modem, MCU, router port forwarding or fixed public IP is needed.
The broker URI remains configurable and outbound over verified WSS/TLS at
`mqtt.smsrelay.ir`.
