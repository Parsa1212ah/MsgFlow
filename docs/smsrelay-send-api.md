# SMSRelay website integration

Create a separate key in the customer dashboard for each website. Select the
same owned device for each key. New keys are restricted to that device.
Use the dashboard to revoke individual keys. Existing keys created before
migration 010 retain organization-wide access until revoked. Rotate them
to device-scoped keys. Keep each key on
the application server in a secret store. Use the organization's device UUID
from the dashboard's authenticated device list (field `id`). The hardware UID
and MAC address cannot be used in its place.

```js
// Server-side only. Calling this function can send a real SMS.
async function sendSms(deviceId, to, text, persistentRequestId) {
  const response = await fetch('https://smsrelay.ir/api/v1/messages', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.SMSRELAY_API_KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ device_id: deviceId, to, text,
      idempotency_key: persistentRequestId }),
    signal: AbortSignal.timeout(15000)
  })
  if (!response.ok) throw new Error('SMSRelay HTTP ' + response.status)
  return response.json()
}
```

Persist a unique request ID of 8–160 characters before calling. HTTP 202
means queued. HTTP 200 returns an existing request. Neither proves receipt.
After a timeout check history and never assign a new ID to an uncertain send.
409 can indicate a conflicting request ID or unavailable device. Check the
error code. 401/403 require checking the key, profile, membership and role.
Bearer keys are limited to message submission. Apply migration 008 before use.

## Prototype checks

The device-service build targets a verified 4 MB ESP32 with the large single
application layout. The existing NVS and application offsets are preserved.
The service task watchdog is 60 seconds. Idle connections with an unconfirmed
heartbeat for 90 seconds request MQTT reconnection. No SMS is replayed by this
check. For the passive test inspect `journalctl -u smsrelay-observe`. Each
sample reads the stored last-seen timestamp. Report stale samples and database
errors separately. A gap in observation invalidates a continuous run.

The development board remains reflashable. Before production provision a
separate signing key under controlled custody, verify the bootloader fits
the chosen partition offset and rehearse signed updates and recovery on
a spare matching board before enabling secure boot and release flash encryption.
Do not publish firmware binaries or device-specific configuration.
