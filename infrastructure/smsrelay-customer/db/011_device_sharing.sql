BEGIN;
CREATE TABLE app.device_shares (
  device_id uuid NOT NULL REFERENCES app.devices(id),
  organization_id uuid NOT NULL REFERENCES app.organizations(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  PRIMARY KEY(device_id,organization_id)
);
GRANT SELECT, INSERT, UPDATE ON app.device_shares TO smsrelay_api;
GRANT SELECT ON app.device_shares TO smsrelay_worker;
CREATE FUNCTION app.share_target_org(p_phone text) RETURNS uuid
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,app AS $$
  SELECT m.organization_id FROM app.users u JOIN app.organization_members m ON m.user_id=u.id
  WHERE u.phone=p_phone AND u.disabled_at IS NULL AND u.profile_completed IS TRUE AND m.role='owner'
  ORDER BY m.created_at LIMIT 1
$$;
REVOKE ALL ON FUNCTION app.share_target_org(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.share_target_org(text) TO smsrelay_api;
CREATE FUNCTION app.shared_ping_received(p_command uuid, p_device uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,app AS $$
  SELECT EXISTS (
    SELECT 1 FROM app.outbox_events e JOIN app.devices d ON d.id=e.aggregate_id
    JOIN app.device_events v ON v.device_id=d.id
    WHERE e.id=p_command AND d.id=p_device AND e.organization_id=app.current_org_id()
      AND e.event_type='device.ping' AND v.event_type='device.ping.result'
      AND v.payload->>'command_id'=e.id::text AND v.payload->>'status'='PONG'
      AND (d.organization_id=app.current_org_id() OR EXISTS (
        SELECT 1 FROM app.device_shares s WHERE s.device_id=d.id
          AND s.organization_id=app.current_org_id() AND s.revoked_at IS NULL))
  )
$$;
REVOKE ALL ON FUNCTION app.shared_ping_received(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.shared_ping_received(uuid,uuid) TO smsrelay_api;
CREATE POLICY shared_device_read ON app.devices FOR SELECT TO smsrelay_api
USING (EXISTS (SELECT 1 FROM app.device_shares s WHERE s.device_id=id
  AND s.organization_id=app.current_org_id() AND s.revoked_at IS NULL));
INSERT INTO app.schema_migrations(version) VALUES ('011_device_sharing') ON CONFLICT DO NOTHING;
COMMIT;
