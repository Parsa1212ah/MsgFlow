BEGIN;
DROP POLICY IF EXISTS api_key_lookup ON app.api_keys;
CREATE POLICY api_key_lookup ON app.api_keys FOR SELECT TO smsrelay_api
USING (revoked_at IS NULL AND key_hash = decode(current_setting('app.request_key_hash',true),'hex'));
INSERT INTO app.schema_migrations(version) VALUES ('008_api_key_lookup') ON CONFLICT DO NOTHING;
COMMIT;
