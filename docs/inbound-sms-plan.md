# Incoming SMS implementation plan

Status: planned, not enabled on a physical device or production service.

The first receiving target is the approved ESP32 + SIM800C prototype. Incoming
messages belong to the organization that owns the device at **the time the
message is committed**. A factory test device must not expose customer traffic
through the admin panel. The customer application will have a separate inbox;
administrative diagnostics may show counts and error codes but not another
tenant's sender or text.

## Existing implementation and gap

- The AT engine recognizes and queues `+CMTI` storage notifications, but its
  UART reader runs only during an AT transaction. There is no continuous
  receiver, `AT+CMGR` reader, modem storage scan, inbound journal, or deletion
  acknowledgement. Merely receiving `+CMTI` is not proof that the SMS has been
  stored in MsgFlow.
- The MQTT worker accepts `sms.result`, `device.online` and `device.ping.result`.
  There is no incoming-message event, inbox table, tenant-scoped inbox API or
  customer inbox view.
- The current device image has a 1 MiB app slot with little remaining space and
  no OTA rollback. Measure the new image before flashing and qualify the 4 MiB
  flash layout separately. Preserve NVS credentials during any layout change.

## Device receive sequence

1. A single UART owner initializes PDU mode, selects a supported SMS storage
   profile, and enables stored-message indications (`+CMTI`). Storage names
   and capacities are queried per modem/SIM; no fixed SIM800C profile or
   operator is assumed. The owner continuously drains UART and serializes
   `AT+CMGR`, send commands and other AT traffic.
2. On boot, reconnect, queue overflow and periodically, scan modem storage.
   A notification is a wakeup hint, not the sole source of truth. Read one
   PDU at a time with bounded length/timeouts; reject or quarantine unsupported
   DCS, malformed lengths and non-SMS-DELIVER frames. Never log sender or body.
3. Before deleting from modem storage, durably record a bounded receive entry
   on ESP32 flash. Track storage generation/index and PDU fingerprint plus a
   persistent event ID, so reboot and index reuse cannot silently identify a
   different message as a duplicate. Stop intake with an explicit full-storage
   alarm when the local journal cannot commit.
4. Publish one receive part per event over authenticated MQTT/TLS at QoS 1.
   Keep the same event ID on reconnection. Broker PUBACK is transport evidence
   only. The cloud commits and deduplicates the event, then publishes an
   application acknowledgement on the device's command topic. Only that ACK
   permits deletion of the corresponding modem slot, after re-reading and
   confirming its fingerprint. If deletion is uncertain, reconcile storage
   before reusing the index. Never resend an outgoing SMS as part of this flow.

## Cloud and inbox

- Add an inbound-part table with a unique `(device_id, event_id)` key, immutable
  raw PDU hash, received timestamps and ownership generation. The worker
  validates the MQTT topic's device UID, event schema, size and active ownership
  inside one database transaction. An event ID reused with different content
  is rejected. ACK follows commit only; duplicate identical events receive the
  same ACK.
- Decode GSM 7-bit and UCS-2 PDU data with strict UDH and DCS checks. Keep
  unsupported encodings as quarantined parts rather than inventing text.
  Reassemble concatenated parts only when originator, coding, reference,
  expected count, ownership generation and a bounded time window agree. Handle
  out-of-order parts and collision/ambiguity explicitly. An incomplete message
  remains marked incomplete in the inbox.
- Store assembled messages with organization and device IDs. Enforce tenant
  row-level security in PostgreSQL and require normal customer authentication
  for paginated inbox API reads. Mask or omit content from routine logs and
  admin-wide status. Define retention and deletion controls before release.
- Add a customer inbox showing sender, device, received time, text and multipart
  completeness. New messages should appear after authenticated refresh or
  polling; the UI must not claim real-time receipt before the backend commit.

## Gates

1. Host tests for PDU decoding, UCS-2 Persian, GSM 7-bit, UDH variants,
   malformed input, duplicate/conflicting events, RLS and multipart assembly.
2. Bench test on the actual ESP32/SIM800C with a controlled incoming SMS.
   Test single English and Persian messages, two-part Persian text, out-of-order
   parts, full SIM storage, UART interleaving with an outgoing command, Wi-Fi
   outage, broker outage and power cuts at journal/ACK/delete boundaries.
3. Verify that every physical message appears once in the correct customer's
   inbox after reconnection. Check that the modem slot is removed only after
   durable cloud acknowledgement. Record actual phone, modem and cloud traces
   without message bodies or credentials in logs.

The SIM800 series AT manual documents `AT+CMGR`, `AT+CPMS`, `AT+CNMI` and the
`+CMTI` storage indication:
https://simcom.ee/documents/SIM800C/SIM800%20Series_AT%20Command%20Manual_V1.10.pdf
The encoding and data-coding rules are specified by 3GPP TS 23.038 and
23.040; implementation must use test vectors from those standards rather than
assuming all incoming text is UCS-2.
