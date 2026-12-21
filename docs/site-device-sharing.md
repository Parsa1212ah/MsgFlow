# Site device sharing

The administrator can share the configured site SMS device with a completed
customer account from Site settings. Enter the customer's registered mobile
number and grant access. The customer can then select the device when creating
a site API key or sending SMS. The device remains owned by its original
organization. Each customer retains their own message history and API keys.
Grants follow the current main site device. Website keys created using shared
access also follow it automatically, including when the device is temporarily
unset. SMS requests authenticated with a following key use its current device.
The administrator can list and remove grants from Site settings.

Revoking access also revokes that organization's following keys and
stops its pending, unpublished SMS commands. Commands already published
may still complete. Check their outcomes before sending again.

Sharing is restricted to the configured site device and requires an
authenticated administrator and CSRF validation. The internal bridge accepts
authenticated loopback requests only. Device credentials are never shared.
The customer must have completed account setup before access can be granted.

## Sending with a website API key

For `POST https://smsrelay.ir/api/v1/messages`, send the key in the
`Authorization: Bearer <API_KEY>` header and a JSON body such as

```json
{
  "to": "09123456789",
  "text": "سلام",
  "idempotency_key": "unique-order-event-123"
}
```

The server resolves the device from the key. A device-scoped key may omit
`device_id`; if supplied, it must match the key's device. Shared main-device
keys always use the current main device. Legacy keys without a device and
session-authenticated requests still require a device UUID.

Use a unique idempotency key per intended message and reuse it for retries
of that same request. A queued response does not confirm handset delivery.
Keep the API key on the server and never commit it to source control.
