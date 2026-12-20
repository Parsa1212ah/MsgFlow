BEGIN;
CREATE TABLE app.altcha_used (
  signature text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);
CREATE INDEX altcha_used_expiry_idx ON app.altcha_used(expires_at);
GRANT SELECT, INSERT, DELETE ON app.altcha_used TO smsrelay_api;
INSERT INTO app.schema_migrations(version) VALUES ('007_altcha_replay') ON CONFLICT DO NOTHING;
COMMIT;
