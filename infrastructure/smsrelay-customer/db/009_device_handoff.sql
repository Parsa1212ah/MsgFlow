BEGIN;
ALTER TABLE app.devices ADD COLUMN IF NOT EXISTS handoff_hash bytea,
  ADD COLUMN IF NOT EXISTS handoff_until timestamptz;
INSERT INTO app.schema_migrations(version) VALUES ('009_device_handoff') ON CONFLICT DO NOTHING;
COMMIT;
