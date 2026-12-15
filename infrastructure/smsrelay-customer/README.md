# SMSRelay production database

This directory contains the PostgreSQL schema for the customer platform. It is
separate from the diagnostic admin service and from the local JSON backend.

The baseline creates a dedicated `app` schema with:

- organizations, users, memberships and revocable sessions;
- devices, one-time claim records and credential hashes;
- tenant-scoped messages, segment evidence, outbox events and device events;
- hashed API keys and append-only audit records;
- PostgreSQL row-level security policies for organization-scoped tables.

The application role is deliberately not the schema owner. API transactions
must set `SET LOCAL app.user_id = '<uuid>'` and `SET LOCAL app.org_id =
'<uuid>'`; RLS then provides a second isolation boundary behind the API's
scoped queries. Worker credentials and broker secrets are separate from the
database role.

Migration `002_membership_rls_context` additionally allows a signed-in user to
resolve only their own membership row before the organization context is known.
Migration `003_device_bootstrap_rls` adds the device-UID context needed for a
time-limited, device-bound HTTPS hello. The hello endpoint updates last-seen
and connectivity status and reports ownership after a customer claim; it does
not claim the device or authorize SMS commands.

## Server bootstrap

The migration is intended for a dedicated `smsrelay` database on PostgreSQL
17. Create a non-login owner role, a least-privilege API login role, and the
database using a random password stored only in a root-readable environment
file. Then run `db/001_initial.sql` as the migration administrator. Never run
the migration against the existing `postgres` database or a shared product
database.

Apply later numbered SQL migrations in order and verify each recorded version
in `app.schema_migrations` before deploying API code that depends on it.

Migration `004_customer_mqtt_worker` adds a five-minute command expiry, bounded
outbox leases with a durable `publishing` state, and the separate
`smsrelay_worker` database role. Expired commands and uncertain or crashed
publications become terminal (`failed`/`unknown`); the worker does not
automatically republish them. Create
a login for the worker outside the migration and grant it membership in that
role; store its password only in `/etc/smsrelay-customer-worker.env`. The worker
role has cross-tenant access only to the devices, messages, outbox, and device
event tables needed to execute its trusted job. The customer API login does
not inherit that role.

Migration `005_fix_message_recipient_constraint` corrects the baseline's E.164
check. The original PostgreSQL regular expression contained two literal
backslashes, rejecting a valid `+98...` recipient even after API validation.
It uses `[+]` to match a literal plus without SQL escape ambiguity. Apply 005
after 004; the first live request was rejected and rolled back before this fix.

The API writes a message and an outbox event in one transaction. The local MQTT
worker implementation publishes a device-scoped command only when the device
is claimed, marked online, and recently seen. Commands expire after five
minutes. A broker PUBACK means broker acceptance only; it does not mean the
device or modem accepted the message. An uncertain broker result is not
automatically republished.

The local ESP32 `MSGFLOW_MQTT_SMS_TEST` profile now implements the customer's
version-1 `sms.send`/`sms.result` contract. It validates expiry and Iranian
number format, sends UCS-2 PDU data, and uses a persistent command journal
before the Ctrl+Z boundary. MQTT connect and the bounded test session publish
`device.online` (30-second interval); the worker records that event as fresh
device presence. The worker dispatches one
in-flight SMS per device and accepts sanitized `sms.result` events.
`MODEM_ACCEPTED` is modem submission acceptance, not handset delivery. This is
still a bounded prototype profile, not always-on production firmware.

For a harmless connectivity check, authenticated `POST /api/v1/devices/ping`
creates a five-minute `device.ping` outbox command and is rate-limited per
device. `GET /api/v1/devices/ping-status?command_id=<uuid>&device_id=<uuid>`
reports `device_received=true` only after a matching device `PONG` event is
stored. HTTP 202 from the POST means only that the database queued the check.

On 2026-12-13 the authorized server received a verified database backup before
migration 004. Migrations 004 and 005 are applied. The separate worker login,
systemd service and per-device MQTT ACL/principal are active. A physical ESP32
identified by its COM5 MAC was associated with the owner's organization in a
one-off audited operator claim. A short-lived audited test session submitted
one customer API request through public HTTPS; its token was revoked after the
test. The outbox was published once; the device returned `OUTCOME_UNKNOWN`.
The owner separately confirmed receipt of the complete Persian multipart SMS.
The database intentionally keeps `unknown` because handset confirmation is not
a modem `+CMGS`/`OK` record. No retry occurred. The current firmware test window
is five minutes after boot, so this is not continuous production service.
A separate authenticated `device.ping` from the public panel API was answered
by the same physical ESP32; `ping-status` returned `device_received=true`.
The ping-status query now compares the JSON command ID with the outer UUID as
text, avoiding an ambiguous PostgreSQL parameter type under the API role.

A later 82-character Persian test returned `+CMGS` and final `OK` for both
parts. The old receiving phone displayed incomplete text; its multipart
rendering remains unverified. The backend stored the complete text and one
outbox attempt. Host decoding verified the firmware's concatenation PDU. A
worker correction allows a valid delayed device result to resolve `unknown`
when that unknown state came only from an uncertain broker acknowledgement or
expiry after dispatch. The modem-uncertain status is not overwritten by this
rule. The corrected worker file was installed with a matching SHA-256 hash and
the service restarted successfully. A controlled delayed-result validation is
still needed.
See [device result reconciliation](../../docs/device-result-reconciliation.md)
for the application-level acknowledgement and safe result replay. The worker's
`SMSRELAY_RESULT_ACKS_ENABLED` setting defaults to off in code; it is enabled in
the prototype server environment after the ESP32 ack/replay firmware was
flashed. HIL confirmed a duplicate result was acknowledged after database
commit and NVS retained the acknowledgement through an ESP32 reboot. This
setting and flow are prototype-only pending release security review and
longer outage/power-cut tests.

Still required before a retail release: one-time claim-code issuance and
ownership transfer, credential rotation/revocation,
rate limiting, email verification, password reset, backup/restore drill,
migration rollback policy, tenant isolation at scale, and always-on firmware.
No customer password, API key, MQTT secret or private key is committed to this
repository.

## API service deployment

`smsrelay-customer-api.service` listens only on `127.0.0.1:8110` and reads its
database secret from `/etc/smsrelay-customer-db.env`; the existing site proxies
`/api/v1/*` internally. The API and `smsrelay-customer-worker.service` are
active. The worker reads separate credentials from
`/etc/smsrelay-customer-worker.env`. Do not copy these environment files,
the ignored local device key or private broker passfile into Git. The
operator-only prototype scripts in this directory require root and should
not be used as a retail onboarding or credential lifecycle API.

The physical prototype `esp32-ec94cb6d7380` is already claimed under the
owner's organization, has an active device MQTT credential, and currently
reports online. The customer API scopes `/api/v1/devices` to that organization,
so this device is already available in the owner's customer panel; no ownership
change or new claim code is required. Keep this customer-owned UID out of the
admin factory-test allowlist and its MQTT ACL.
