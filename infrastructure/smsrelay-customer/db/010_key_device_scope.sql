BEGIN;
ALTER TABLE app.api_keys ADD COLUMN IF NOT EXISTS device_id uuid REFERENCES app.devices(id);
INSERT INTO app.schema_migrations(version) VALUES ('010_key_device_scope') ON CONFLICT DO NOTHING;
COMMIT;
