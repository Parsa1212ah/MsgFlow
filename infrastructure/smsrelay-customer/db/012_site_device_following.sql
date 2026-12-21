BEGIN;
CREATE TABLE app.site_device_binding (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  device_id uuid REFERENCES app.devices(id)
);
INSERT INTO app.site_device_binding(singleton) VALUES(true);
CREATE TABLE app.site_device_grants (
  organization_id uuid PRIMARY KEY REFERENCES app.organizations(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
INSERT INTO app.site_device_grants(organization_id)
SELECT DISTINCT s.organization_id FROM app.device_shares s JOIN app.devices d ON d.id=s.device_id
WHERE s.revoked_at IS NULL AND d.organization_id IS DISTINCT FROM s.organization_id
ON CONFLICT DO NOTHING;
ALTER TABLE app.api_keys ADD COLUMN follows_site_device boolean NOT NULL DEFAULT false;
UPDATE app.api_keys k SET follows_site_device=true
FROM app.device_shares s JOIN app.devices d ON d.id=s.device_id
WHERE k.device_id=s.device_id AND k.organization_id=s.organization_id
  AND s.revoked_at IS NULL AND d.organization_id IS DISTINCT FROM s.organization_id;
GRANT SELECT, INSERT, UPDATE ON app.site_device_binding,app.site_device_grants TO smsrelay_api;
GRANT SELECT ON app.site_device_binding,app.site_device_grants TO smsrelay_worker;
CREATE FUNCTION app.has_site_device_access(p_device uuid,p_org uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS(SELECT 1 FROM app.site_device_binding b JOIN app.site_device_grants g ON g.organization_id=p_org
    WHERE b.singleton AND b.device_id=p_device AND g.revoked_at IS NULL)
$$;
GRANT EXECUTE ON FUNCTION app.has_site_device_access(uuid,uuid) TO smsrelay_api,smsrelay_worker;
CREATE OR REPLACE FUNCTION app.shared_ping_received(p_command uuid,p_device uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,app AS $$
  SELECT EXISTS (
    SELECT 1 FROM app.outbox_events e JOIN app.devices d ON d.id=e.aggregate_id
    JOIN app.device_events v ON v.device_id=d.id
    WHERE e.id=p_command AND d.id=p_device AND e.organization_id=app.current_org_id()
      AND e.event_type='device.ping' AND v.event_type='device.ping.result'
      AND v.payload->>'command_id'=e.id::text AND v.payload->>'status'='PONG'
      AND (d.organization_id=app.current_org_id() OR app.has_site_device_access(d.id,app.current_org_id()))
  )
$$;
DROP POLICY shared_device_read ON app.devices;
CREATE POLICY shared_device_read ON app.devices FOR SELECT TO smsrelay_api
USING (app.has_site_device_access(id,app.current_org_id()));
CREATE FUNCTION app.site_grant_list() RETURNS TABLE(organization_id uuid,phone text,organization_name text,created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,app AS $$
  SELECT o.id,u.phone,o.name,g.created_at FROM app.site_device_grants g
  JOIN app.organizations o ON o.id=g.organization_id
  JOIN app.organization_members m ON m.organization_id=o.id AND m.role='owner'
  JOIN app.users u ON u.id=m.user_id WHERE g.revoked_at IS NULL
$$;
REVOKE ALL ON FUNCTION app.site_grant_list() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.site_grant_list() TO smsrelay_api;
CREATE FUNCTION app.bind_site_device(p_uid text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,app AS $$
DECLARE old_id uuid; new_id uuid;
BEGIN
  SELECT device_id INTO old_id FROM app.site_device_binding WHERE singleton FOR UPDATE;
  IF p_uid <> '' THEN
    SELECT id INTO new_id FROM app.devices WHERE device_uid=p_uid AND revoked_at IS NULL
      AND status IN ('online','offline') AND organization_id IS NOT NULL;
    IF new_id IS NULL THEN RETURN false; END IF;
  END IF;
  IF old_id IS NOT DISTINCT FROM new_id THEN RETURN true; END IF;
  WITH stopped AS (
    UPDATE app.outbox_events e SET status='dead_letter',last_error='SITE_DEVICE_CHANGED'
    FROM app.messages m JOIN app.site_device_grants g ON g.organization_id=m.organization_id
    JOIN app.devices d ON d.id=m.device_id
    WHERE e.aggregate_type='message' AND e.aggregate_id=m.id AND e.organization_id=m.organization_id
      AND m.device_id=old_id AND g.revoked_at IS NULL AND m.organization_id IS DISTINCT FROM d.organization_id
      AND e.status='pending' AND m.status='queued' RETURNING m.id
  ) UPDATE app.messages SET status='cancelled',error_code='SITE_DEVICE_CHANGED',completed_at=now(),updated_at=now()
    WHERE id IN (SELECT id FROM stopped) AND status='queued';
  UPDATE app.site_device_binding SET device_id=new_id WHERE singleton;
  UPDATE app.api_keys SET device_id=new_id WHERE follows_site_device AND revoked_at IS NULL;
  RETURN true;
END
$$;
REVOKE ALL ON FUNCTION app.bind_site_device(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.bind_site_device(text) TO smsrelay_api;
INSERT INTO app.schema_migrations(version) VALUES ('012_site_device_following') ON CONFLICT DO NOTHING;
COMMIT;
