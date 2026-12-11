-- Allow a signed-in user to resolve only their own membership row before the
-- organization context is known, while preserving tenant isolation.
BEGIN;

DROP POLICY IF EXISTS organization_members_org_policy ON app.organization_members;
CREATE POLICY organization_members_org_policy
  ON app.organization_members
  USING (organization_id = app.current_org_id() OR user_id = app.current_user_id())
  WITH CHECK (organization_id = app.current_org_id() OR user_id = app.current_user_id());

INSERT INTO app.schema_migrations(version)
VALUES ('002_membership_rls_context')
ON CONFLICT (version) DO NOTHING;

COMMIT;
