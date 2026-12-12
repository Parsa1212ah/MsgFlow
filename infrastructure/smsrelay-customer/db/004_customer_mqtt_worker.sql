-- Dedicated least-privilege database role for the trusted MQTT worker.
-- The worker can process all tenants, but customer API queries remain protected
-- by the existing organization RLS policies and smsrelay_api role.
BEGIN;

-- A durable publishing state prevents a crashed worker from automatically
-- replaying a command whose broker outcome may already have succeeded.
ALTER TABLE app.outbox_events
  DROP CONSTRAINT IF EXISTS outbox_events_status_check;
ALTER TABLE app.outbox_events
  ADD CONSTRAINT outbox_events_status_check
  CHECK (status IN ('pending', 'publishing', 'published', 'failed', 'dead_letter'));

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'smsrelay_worker') THEN
    CREATE ROLE smsrelay_worker NOLOGIN;
  END IF;
END
$$;

ALTER TABLE app.messages
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;
UPDATE app.messages
  SET expires_at = created_at + interval '5 minutes'
  WHERE expires_at IS NULL;
ALTER TABLE app.messages
  ALTER COLUMN expires_at SET DEFAULT (now() + interval '5 minutes'),
  ALTER COLUMN expires_at SET NOT NULL;

ALTER TABLE app.outbox_events
  ADD COLUMN IF NOT EXISTS lease_token uuid,
  ADD COLUMN IF NOT EXISTS lease_until timestamptz;
CREATE INDEX IF NOT EXISTS outbox_worker_stale_publish_idx
  ON app.outbox_events (lease_until)
  WHERE status = 'publishing';

GRANT USAGE ON SCHEMA app TO smsrelay_worker;
GRANT SELECT ON app.organizations TO smsrelay_worker;
GRANT SELECT, UPDATE ON app.devices, app.messages, app.outbox_events TO smsrelay_worker;
GRANT SELECT, INSERT ON app.device_events TO smsrelay_worker;

DROP POLICY IF EXISTS devices_worker_policy ON app.devices;
CREATE POLICY devices_worker_policy ON app.devices
  FOR ALL TO smsrelay_worker USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS messages_worker_policy ON app.messages;
CREATE POLICY messages_worker_policy ON app.messages
  FOR ALL TO smsrelay_worker USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS outbox_worker_policy ON app.outbox_events;
CREATE POLICY outbox_worker_policy ON app.outbox_events
  FOR ALL TO smsrelay_worker USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS device_events_worker_policy ON app.device_events;
CREATE POLICY device_events_worker_policy ON app.device_events
  FOR ALL TO smsrelay_worker USING (true) WITH CHECK (true);

INSERT INTO app.schema_migrations(version)
VALUES ('004_customer_mqtt_worker')
ON CONFLICT (version) DO NOTHING;

COMMIT;
