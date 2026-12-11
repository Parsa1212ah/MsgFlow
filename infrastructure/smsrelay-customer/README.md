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
time-limited, device-bound HTTPS hello. The hello endpoint only updates last
seen state and reports ownership; it does not claim the device or authorize SMS
commands.

## Server bootstrap

The migration is intended for a dedicated `smsrelay` database on PostgreSQL
17. Create a non-login owner role, a least-privilege API login role, and the
database using a random password stored only in a root-readable environment
file. Then run `db/001_initial.sql` as the migration administrator. Never run
the migration against the existing `postgres` database or a shared product
database.

Apply later numbered SQL migrations in order and verify each recorded version
in `app.schema_migrations` before deploying API code that depends on it.

The schema does not enable SMS dispatch by itself. The API must write a message
and an outbox event in one transaction; a future worker publishes only the
device's authorized command topic. Unknown modem outcomes remain unknown and
are never automatically retried.

Before production use, complete the API service, worker, broker ACL lifecycle,
backup/restore drill, migration rollback policy, secret rotation and tenant
isolation tests. No customer password, API key, MQTT secret or private key is
committed to this repository.

## API service deployment

`smsrelay-customer-api.service` is the isolated systemd unit for the production
customer API. It listens only on `127.0.0.1:8110` and reads the database secret
from `/etc/smsrelay-customer-db.env`; a reverse-proxy route must be reviewed
and enabled separately. The API writes queued messages and their outbox event
atomically, but an MQTT outbox worker is intentionally a separate milestone.
