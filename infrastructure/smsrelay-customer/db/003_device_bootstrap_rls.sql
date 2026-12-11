-- Permit the API to authenticate a device by UID + one-time bootstrap bearer.
-- Device IDs are identifiers; the 256-bit token remains secret and is stored
-- only as a SHA-256 digest in device_credentials.
BEGIN;

CREATE OR REPLACE FUNCTION app.current_device_uid() RETURNS text
LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('app.device_uid', true), '') $$;

DROP POLICY IF EXISTS devices_org_policy ON app.devices;
CREATE POLICY devices_org_policy ON app.devices
  USING (organization_id IS NULL OR organization_id = app.current_org_id()
         OR device_uid = app.current_device_uid())
  WITH CHECK (organization_id IS NULL OR organization_id = app.current_org_id()
              OR device_uid = app.current_device_uid());

DROP POLICY IF EXISTS device_credentials_org_policy ON app.device_credentials;
CREATE POLICY device_credentials_org_policy ON app.device_credentials
  USING (EXISTS (
    SELECT 1 FROM app.devices d WHERE d.id = device_id
      AND (d.organization_id = app.current_org_id()
           OR d.device_uid = app.current_device_uid())))
  WITH CHECK (EXISTS (
    SELECT 1 FROM app.devices d WHERE d.id = device_id
      AND (d.organization_id = app.current_org_id()
           OR d.device_uid = app.current_device_uid())));

INSERT INTO app.schema_migrations(version)
VALUES ('003_device_bootstrap_rls')
ON CONFLICT (version) DO NOTHING;

COMMIT;
