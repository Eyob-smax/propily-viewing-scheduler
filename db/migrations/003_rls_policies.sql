-- Enable and force Row-Level Security on every multi-tenant table
ALTER TABLE agencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE agencies FORCE ROW LEVEL SECURITY;

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;

ALTER TABLE user_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_credentials FORCE ROW LEVEL SECURITY;

ALTER TABLE properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE properties FORCE ROW LEVEL SECURITY;

ALTER TABLE viewings ENABLE ROW LEVEL SECURITY;
ALTER TABLE viewings FORCE ROW LEVEL SECURITY;

ALTER TABLE magic_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE magic_links FORCE ROW LEVEL SECURITY;

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;

-- 1. Agencies: visible only to members of that agency
DROP POLICY IF EXISTS agencies_select_own ON agencies;
CREATE POLICY agencies_select_own ON agencies
  FOR SELECT
  TO app_user
  USING (id = app_agency_id());

-- 2. Users: Agency Admin sees all users in their agency; Agent and Landlord see only themselves
DROP POLICY IF EXISTS users_select_scoped ON users;
CREATE POLICY users_select_scoped ON users
  FOR SELECT
  TO app_user
  USING (
    agency_id = app_agency_id()
    AND (
      app_user_role() = 'agency_admin'
      OR id = app_user_id()
    )
  );

-- 3. Properties:
--    Agency Admin: full access in own agency
--    Agent: read all properties in own agency (needed to schedule viewings)
--    Landlord: read-only access to properties they own in own agency
DROP POLICY IF EXISTS properties_admin_all ON properties;
CREATE POLICY properties_admin_all ON properties
  FOR ALL
  TO app_user
  USING (agency_id = app_agency_id() AND app_user_role() = 'agency_admin')
  WITH CHECK (agency_id = app_agency_id() AND app_user_role() = 'agency_admin');

DROP POLICY IF EXISTS properties_agent_select ON properties;
CREATE POLICY properties_agent_select ON properties
  FOR SELECT
  TO app_user
  USING (agency_id = app_agency_id() AND app_user_role() = 'agent');

DROP POLICY IF EXISTS properties_landlord_select ON properties;
CREATE POLICY properties_landlord_select ON properties
  FOR SELECT
  TO app_user
  USING (
    agency_id = app_agency_id()
    AND app_user_role() = 'landlord'
    AND landlord_id = app_user_id()
  );

-- 4. Viewings:
--    Agency Admin: full access in own agency
--    Agent: read, create, and update ONLY their own diary (agent_id = app_user_id())
--    Landlord: read-only access to viewings for properties they own
DROP POLICY IF EXISTS viewings_admin_all ON viewings;
CREATE POLICY viewings_admin_all ON viewings
  FOR ALL
  TO app_user
  USING (agency_id = app_agency_id() AND app_user_role() = 'agency_admin')
  WITH CHECK (agency_id = app_agency_id() AND app_user_role() = 'agency_admin');

DROP POLICY IF EXISTS viewings_agent_select ON viewings;
CREATE POLICY viewings_agent_select ON viewings
  FOR SELECT
  TO app_user
  USING (
    agency_id = app_agency_id()
    AND app_user_role() = 'agent'
    AND agent_id = app_user_id()
  );

DROP POLICY IF EXISTS viewings_agent_insert ON viewings;
CREATE POLICY viewings_agent_insert ON viewings
  FOR INSERT
  TO app_user
  WITH CHECK (
    agency_id = app_agency_id()
    AND app_user_role() = 'agent'
    AND agent_id = app_user_id()
  );

DROP POLICY IF EXISTS viewings_agent_update ON viewings;
CREATE POLICY viewings_agent_update ON viewings
  FOR UPDATE
  TO app_user
  USING (
    agency_id = app_agency_id()
    AND app_user_role() = 'agent'
    AND agent_id = app_user_id()
  )
  WITH CHECK (
    agency_id = app_agency_id()
    AND app_user_role() = 'agent'
    AND agent_id = app_user_id()
  );

DROP POLICY IF EXISTS viewings_landlord_select ON viewings;
CREATE POLICY viewings_landlord_select ON viewings
  FOR SELECT
  TO app_user
  USING (
    agency_id = app_agency_id()
    AND app_user_role() = 'landlord'
    AND EXISTS (
      SELECT 1
      FROM properties p
      WHERE p.id = viewings.property_id
        AND p.agency_id = app_agency_id()
        AND p.landlord_id = app_user_id()
    )
  );

-- 5. Magic Links:
--    Agency Admin: manage magic links for any viewing in own agency
--    Agent: manage magic links ONLY for viewings in their own diary
DROP POLICY IF EXISTS magic_links_admin_select ON magic_links;
CREATE POLICY magic_links_admin_select ON magic_links
  FOR SELECT
  TO app_user
  USING (agency_id = app_agency_id() AND app_user_role() = 'agency_admin');

DROP POLICY IF EXISTS magic_links_admin_insert ON magic_links;
CREATE POLICY magic_links_admin_insert ON magic_links
  FOR INSERT
  TO app_user
  WITH CHECK (agency_id = app_agency_id() AND app_user_role() = 'agency_admin');

DROP POLICY IF EXISTS magic_links_admin_update ON magic_links;
CREATE POLICY magic_links_admin_update ON magic_links
  FOR UPDATE
  TO app_user
  USING (agency_id = app_agency_id() AND app_user_role() = 'agency_admin')
  WITH CHECK (agency_id = app_agency_id() AND app_user_role() = 'agency_admin');

DROP POLICY IF EXISTS magic_links_agent_select ON magic_links;
CREATE POLICY magic_links_agent_select ON magic_links
  FOR SELECT
  TO app_user
  USING (
    agency_id = app_agency_id()
    AND app_user_role() = 'agent'
    AND EXISTS (
      SELECT 1
      FROM viewings v
      WHERE v.id = magic_links.viewing_id
        AND v.agency_id = app_agency_id()
        AND v.agent_id = app_user_id()
    )
  );

DROP POLICY IF EXISTS magic_links_agent_insert ON magic_links;
CREATE POLICY magic_links_agent_insert ON magic_links
  FOR INSERT
  TO app_user
  WITH CHECK (
    agency_id = app_agency_id()
    AND app_user_role() = 'agent'
    AND EXISTS (
      SELECT 1
      FROM viewings v
      WHERE v.id = magic_links.viewing_id
        AND v.agency_id = app_agency_id()
        AND v.agent_id = app_user_id()
    )
  );

DROP POLICY IF EXISTS magic_links_agent_update ON magic_links;
CREATE POLICY magic_links_agent_update ON magic_links
  FOR UPDATE
  TO app_user
  USING (
    agency_id = app_agency_id()
    AND app_user_role() = 'agent'
    AND EXISTS (
      SELECT 1
      FROM viewings v
      WHERE v.id = magic_links.viewing_id
        AND v.agency_id = app_agency_id()
        AND v.agent_id = app_user_id()
    )
  )
  WITH CHECK (
    agency_id = app_agency_id()
    AND app_user_role() = 'agent'
    AND EXISTS (
      SELECT 1
      FROM viewings v
      WHERE v.id = magic_links.viewing_id
        AND v.agency_id = app_agency_id()
        AND v.agent_id = app_user_id()
    )
  );

-- 6. Audit Logs: readable ONLY by Agency Admin of that agency; written solely via trigger
DROP POLICY IF EXISTS audit_logs_admin_select ON audit_logs;
CREATE POLICY audit_logs_admin_select ON audit_logs
  FOR SELECT
  TO app_user
  USING (agency_id = app_agency_id() AND app_user_role() = 'agency_admin');
