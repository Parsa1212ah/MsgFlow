# Device presence in the SMSRelay panels

## Status source

The ESP32 publishes `device.online` while its MQTT test session is connected.
The customer MQTT worker stores the event time in `app.devices.last_seen_at`
and changes the owned device state to `online`. The worker marks it `offline`
when no fresh event has arrived for 90 seconds. The authenticated customer API
returns only devices belonging to the signed-in customer's organization, so the
customer UI uses the same tenant boundary as the device list.

## Panel behavior

- The customer dashboard lists the customer's devices and shows each device's
  online state and last contact. It refreshes presence every 15 seconds.
- The administrator panel lists only exact pre-customer factory-test UIDs from
  `SMSRELAY_TEST_DEVICE_UIDS`. Its device-management form can add/remove a
  factory UID after its unique MQTT credential and device-scoped ACL exist; it
  refuses customer-claimed devices. The form only updates the test allowlist
  and admin ACL; it does not provision device credentials or claim ownership.
  The panel shows each device's last contact and status, refreshes every
  2.5 seconds, and marks it offline after 90 seconds without an event. The
  selected UID is carried with every queued attempt and MQTT topic.
- Both panels show an unknown/unavailable state when no event exists or the API
  cannot refresh, rather than inventing a live state from local browser data.
- Local preview mode does not claim that a device is online.

## Meaning and limits

`Online` means a recent authenticated device event reached the server. `Offline`
means the last event is stale. The server cannot distinguish a powered-off
device from Wi-Fi loss, an internet outage, an MQTT reconnect, or a server-side
event processing failure. This is connection presence, not a direct power
sensor reading. The prototype now runs the persistent engineering profile,
which publishes `device.online` every 30 seconds; the server marks it offline
after 90 seconds without an event. The previous five-minute panel-test profile
was replaced after it caused the recurring offline status. Long-duration soak
and forced network-interruption recovery still need verification.

The legacy `SMSRELAY_TEST_DEVICE_UID` remains only to associate older history
entries that predate per-attempt device IDs. If `SMSRELAY_TEST_DEVICE_UIDS` is
present, it is the authoritative list; an empty value means no factory device
is approved. The MQTT admin ACL grants exact command and event topics only for
that list. An administrator can explicitly enable a customer device with the
owner's permission. Its authorization is bound to the current organization
and checked again before SMS dispatch. Removing it revokes admin access while
preserving customer ownership. The customer panel uses the tenant-scoped API.
The admin status card appears only after a device is selected.

## Current implementation state

The repository's existing `npm test` suite passes 56/56. It does not directly
exercise the new customer presence rendering, and no interactive browser-layout
check was performed. The updated customer app and admin assets were deployed
to the existing SMSRelay host on 2026-12-13 after backing up the prior files to
`/home/aschkan/Desktop/smsrelay-presence-backup-20261213`. The admin service is
active; local upstream checks returned 200 for the home page, customer app, and
admin page, and 401 for unauthenticated customer/admin status routes. Public
HTTPS requests returned 200 for the customer and admin scripts. No MQTT
command or SMS was sent during deployment.
