-- SMSRelay production database baseline.
-- Run as a migration administrator against the dedicated `smsrelay` database.
-- Application sessions must SET LOCAL app.user_id/app.org_id inside a transaction.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'smsrelay_owner') THEN
    CREATE ROLE smsrelay_owner NOLOGIN;
  END IF;
END
$$;

CREATE SCHEMA IF NOT EXISTS app AUTHORIZATION smsrelay_owner;
SET LOCAL ROLE smsrelay_owner;

CREATE TABLE IF NOT EXISTS app.schema_migrations (
  version text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 160),
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (slug)
);

CREATE TABLE IF NOT EXISTS app.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 160),
  password_hash text NOT NULL,
  password_algorithm text NOT NULL DEFAULT 'scrypt-v1',
  disabled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_uq ON app.users (lower(email));

CREATE TABLE IF NOT EXISTS app.organization_members (
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'admin', 'operator', 'viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id)
);
CREATE INDEX IF NOT EXISTS organization_members_user_idx ON app.organization_members (user_id, organization_id);

CREATE TABLE IF NOT EXISTS app.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  ip_address inet,
  user_agent text
);
CREATE INDEX IF NOT EXISTS sessions_active_idx ON app.sessions (user_id, expires_at) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS app.devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_uid text NOT NULL UNIQUE CHECK (char_length(device_uid) BETWEEN 8 AND 128),
  organization_id uuid REFERENCES app.organizations(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  status text NOT NULL DEFAULT 'unclaimed' CHECK (status IN ('unclaimed', 'claim_pending', 'online', 'offline', 'revoked', 'quarantined')),
  hardware_model text NOT NULL DEFAULT 'ESP32 + SIM800C',
  firmware_version text,
  capabilities jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(capabilities) = 'object'),
  last_seen_at timestamptz,
  claimed_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS devices_org_status_idx ON app.devices (organization_id, status);

CREATE TABLE IF NOT EXISTS app.device_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES app.devices(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  code_hash bytea NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  created_by uuid REFERENCES app.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS device_claims_active_uq ON app.device_claims (device_id) WHERE consumed_at IS NULL;
CREATE INDEX IF NOT EXISTS device_claims_lookup_idx ON app.device_claims (code_hash, expires_at) WHERE consumed_at IS NULL;

CREATE TABLE IF NOT EXISTS app.device_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES app.devices(id) ON DELETE CASCADE,
  credential_type text NOT NULL CHECK (credential_type IN ('bootstrap_token', 'mqtt_password', 'client_certificate')),
  credential_hash bytea NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  UNIQUE (device_id, credential_type, credential_hash)
);
CREATE INDEX IF NOT EXISTS device_credentials_active_idx ON app.device_credentials (device_id, credential_type) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS app.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE RESTRICT,
  device_id uuid REFERENCES app.devices(id) ON DELETE RESTRICT,
  created_by uuid REFERENCES app.users(id) ON DELETE SET NULL,
  idempotency_key text NOT NULL CHECK (char_length(idempotency_key) BETWEEN 8 AND 160),
  recipient_e164 text NOT NULL CHECK (recipient_e164 ~ '^\\+[1-9][0-9]{7,14}$'),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 512),
  encoding text NOT NULL DEFAULT 'auto' CHECK (encoding IN ('auto', 'gsm7', 'ucs2')),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'dispatched', 'submitted', 'accepted', 'delivered', 'failed', 'unknown', 'cancelled')),
  error_code text,
  error_detail text,
  submitted_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS messages_org_created_idx ON app.messages (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS messages_device_status_idx ON app.messages (device_id, status, created_at);

CREATE TABLE IF NOT EXISTS app.message_segments (
  message_id uuid NOT NULL REFERENCES app.messages(id) ON DELETE CASCADE,
  segment_index integer NOT NULL CHECK (segment_index > 0),
  segment_count integer NOT NULL CHECK (segment_count > 0),
  pdu_hex text CHECK (pdu_hex IS NULL OR pdu_hex ~ '^[0-9A-Fa-f]+$'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'submission_started', 'accepted', 'delivered', 'failed', 'unknown')),
  modem_reference integer,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, segment_index),
  CHECK (segment_index <= segment_count)
);

CREATE TABLE IF NOT EXISTS app.outbox_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES app.organizations(id) ON DELETE CASCADE,
  aggregate_type text NOT NULL,
  aggregate_id uuid NOT NULL,
  event_type text NOT NULL,
  topic text NOT NULL,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published', 'failed', 'dead_letter')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  available_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS outbox_ready_idx ON app.outbox_events (available_at, created_at) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS app.device_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES app.devices(id) ON DELETE CASCADE,
  event_id text NOT NULL,
  event_type text NOT NULL,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (device_id, event_id)
);
CREATE INDEX IF NOT EXISTS device_events_device_received_idx ON app.device_events (device_id, received_at DESC);

CREATE TABLE IF NOT EXISTS app.api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES app.organizations(id) ON DELETE CASCADE,
  created_by uuid REFERENCES app.users(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  key_prefix text NOT NULL,
  key_hash bytea NOT NULL UNIQUE,
  scopes jsonb NOT NULL DEFAULT '["messages:write"]'::jsonb CHECK (jsonb_typeof(scopes) = 'array'),
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS api_keys_org_active_idx ON app.api_keys (organization_id) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS app.audit_log (
  id bigserial PRIMARY KEY,
  organization_id uuid REFERENCES app.organizations(id) ON DELETE SET NULL,
  actor_user_id uuid REFERENCES app.users(id) ON DELETE SET NULL,
  actor_device_id uuid REFERENCES app.devices(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_type text,
  target_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_org_created_idx ON app.audit_log (organization_id, created_at DESC);

CREATE OR REPLACE FUNCTION app.current_org_id() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('app.org_id', true), '')::uuid $$;
CREATE OR REPLACE FUNCTION app.current_user_id() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('app.user_id', true), '')::uuid $$;
CREATE OR REPLACE FUNCTION app.current_device_uid() RETURNS text
LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('app.device_uid', true), '') $$;

ALTER TABLE app.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.device_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.device_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.message_segments ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.outbox_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.device_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.audit_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS organization_members_org_policy ON app.organization_members;
CREATE POLICY organization_members_org_policy ON app.organization_members USING (organization_id = app.current_org_id() OR user_id = app.current_user_id()) WITH CHECK (organization_id = app.current_org_id() OR user_id = app.current_user_id());
DROP POLICY IF EXISTS devices_org_policy ON app.devices;
CREATE POLICY devices_org_policy ON app.devices USING (organization_id IS NULL OR organization_id = app.current_org_id() OR device_uid = app.current_device_uid()) WITH CHECK (organization_id IS NULL OR organization_id = app.current_org_id() OR device_uid = app.current_device_uid());
DROP POLICY IF EXISTS device_claims_org_policy ON app.device_claims;
CREATE POLICY device_claims_org_policy ON app.device_claims USING (organization_id = app.current_org_id()) WITH CHECK (organization_id = app.current_org_id());
DROP POLICY IF EXISTS device_credentials_org_policy ON app.device_credentials;
CREATE POLICY device_credentials_org_policy ON app.device_credentials USING (EXISTS (SELECT 1 FROM app.devices d WHERE d.id = device_id AND (d.organization_id = app.current_org_id() OR d.device_uid = app.current_device_uid()))) WITH CHECK (EXISTS (SELECT 1 FROM app.devices d WHERE d.id = device_id AND (d.organization_id = app.current_org_id() OR d.device_uid = app.current_device_uid())));
DROP POLICY IF EXISTS messages_org_policy ON app.messages;
CREATE POLICY messages_org_policy ON app.messages USING (organization_id = app.current_org_id()) WITH CHECK (organization_id = app.current_org_id());
DROP POLICY IF EXISTS message_segments_org_policy ON app.message_segments;
CREATE POLICY message_segments_org_policy ON app.message_segments USING (EXISTS (SELECT 1 FROM app.messages m WHERE m.id = message_id AND m.organization_id = app.current_org_id())) WITH CHECK (EXISTS (SELECT 1 FROM app.messages m WHERE m.id = message_id AND m.organization_id = app.current_org_id()));
DROP POLICY IF EXISTS outbox_org_policy ON app.outbox_events;
CREATE POLICY outbox_org_policy ON app.outbox_events USING (organization_id = app.current_org_id()) WITH CHECK (organization_id = app.current_org_id());
DROP POLICY IF EXISTS device_events_org_policy ON app.device_events;
CREATE POLICY device_events_org_policy ON app.device_events USING (EXISTS (SELECT 1 FROM app.devices d WHERE d.id = device_id AND d.organization_id = app.current_org_id())) WITH CHECK (EXISTS (SELECT 1 FROM app.devices d WHERE d.id = device_id AND d.organization_id = app.current_org_id()));
DROP POLICY IF EXISTS api_keys_org_policy ON app.api_keys;
CREATE POLICY api_keys_org_policy ON app.api_keys USING (organization_id = app.current_org_id()) WITH CHECK (organization_id = app.current_org_id());
DROP POLICY IF EXISTS audit_org_policy ON app.audit_log;
CREATE POLICY audit_org_policy ON app.audit_log USING (organization_id = app.current_org_id()) WITH CHECK (organization_id = app.current_org_id());

ALTER TABLE app.organization_members FORCE ROW LEVEL SECURITY;
ALTER TABLE app.devices FORCE ROW LEVEL SECURITY;
ALTER TABLE app.device_claims FORCE ROW LEVEL SECURITY;
ALTER TABLE app.device_credentials FORCE ROW LEVEL SECURITY;
ALTER TABLE app.messages FORCE ROW LEVEL SECURITY;
ALTER TABLE app.message_segments FORCE ROW LEVEL SECURITY;
ALTER TABLE app.outbox_events FORCE ROW LEVEL SECURITY;
ALTER TABLE app.device_events FORCE ROW LEVEL SECURITY;
ALTER TABLE app.api_keys FORCE ROW LEVEL SECURITY;
ALTER TABLE app.audit_log FORCE ROW LEVEL SECURITY;

RESET ROLE;
GRANT USAGE ON SCHEMA app TO smsrelay_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA app TO smsrelay_api;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA app TO smsrelay_api;
ALTER DEFAULT PRIVILEGES FOR ROLE smsrelay_owner IN SCHEMA app GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO smsrelay_api;
ALTER DEFAULT PRIVILEGES FOR ROLE smsrelay_owner IN SCHEMA app GRANT USAGE, SELECT ON SEQUENCES TO smsrelay_api;

INSERT INTO app.schema_migrations(version) VALUES ('001_initial') ON CONFLICT (version) DO NOTHING;

COMMIT;
