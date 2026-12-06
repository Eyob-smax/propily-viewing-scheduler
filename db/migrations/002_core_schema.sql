CREATE TABLE IF NOT EXISTS agencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  timezone text NOT NULL DEFAULT 'Europe/London',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('agency_admin', 'agent', 'landlord')),
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  work_start_time time NOT NULL DEFAULT '09:00',
  work_end_time time NOT NULL DEFAULT '18:00',
  work_days int[] NOT NULL DEFAULT '{1,2,3,4,5,6,7}',
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, agency_id)
);

-- Isolated credential store; app_user has zero direct privileges on this table
CREATE TABLE IF NOT EXISTS user_credentials (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  password_hash text NOT NULL
);

CREATE TABLE IF NOT EXISTS properties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  landlord_id uuid NOT NULL,
  title text NOT NULL,
  address text NOT NULL,
  postcode text NOT NULL,
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  bedrooms int NOT NULL DEFAULT 2 CHECK (bedrooms >= 0),
  rent_pcm int NOT NULL DEFAULT 2200 CHECK (rent_pcm >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, agency_id),
  FOREIGN KEY (landlord_id, agency_id) REFERENCES users(id, agency_id)
);

CREATE TABLE IF NOT EXISTS viewings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  property_id uuid NOT NULL,
  agent_id uuid NOT NULL,
  applicant_name text NOT NULL,
  applicant_email text NOT NULL,
  applicant_phone text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  UNIQUE (id, agency_id),
  FOREIGN KEY (property_id, agency_id) REFERENCES properties(id, agency_id) ON DELETE CASCADE,
  FOREIGN KEY (agent_id, agency_id) REFERENCES users(id, agency_id),
  CONSTRAINT no_property_double_booking EXCLUDE USING gist (
    property_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status <> 'cancelled'),
  CONSTRAINT no_agent_double_booking EXCLUDE USING gist (
    agent_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status <> 'cancelled')
);

CREATE TABLE IF NOT EXISTS magic_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  viewing_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (viewing_id, agency_id) REFERENCES viewings(id, agency_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  viewing_id uuid REFERENCES viewings(id) ON DELETE SET NULL,
  actor_type text NOT NULL CHECK (actor_type IN ('user', 'applicant', 'system')),
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  actor_name text NOT NULL,
  actor_role text NOT NULL,
  action text NOT NULL,
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for fast calendar, audit, and availability queries
CREATE INDEX IF NOT EXISTS idx_properties_agency ON properties (agency_id);
CREATE INDEX IF NOT EXISTS idx_viewings_agency_starts ON viewings (agency_id, starts_at);
CREATE INDEX IF NOT EXISTS idx_viewings_agent_starts ON viewings (agent_id, starts_at);
CREATE INDEX IF NOT EXISTS idx_viewings_property_starts ON viewings (property_id, starts_at);
CREATE INDEX IF NOT EXISTS idx_magic_links_viewing ON magic_links (viewing_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_agency_created ON audit_logs (agency_id, created_at DESC);

-- Enforce role invariants on foreign key references (e.g. only agents can host viewings)
CREATE OR REPLACE FUNCTION enforce_property_landlord_role() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text;
BEGIN
  SELECT role INTO v_role FROM users WHERE id = NEW.landlord_id AND agency_id = NEW.agency_id;
  IF v_role IS DISTINCT FROM 'landlord' THEN
    RAISE EXCEPTION 'landlord_id must reference a landlord in the same agency'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_properties_landlord_role ON properties;
CREATE TRIGGER trg_properties_landlord_role
  BEFORE INSERT OR UPDATE OF landlord_id, agency_id ON properties
  FOR EACH ROW EXECUTE FUNCTION enforce_property_landlord_role();

CREATE OR REPLACE FUNCTION enforce_viewing_agent_role() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text;
BEGIN
  SELECT role INTO v_role FROM users WHERE id = NEW.agent_id AND agency_id = NEW.agency_id;
  IF v_role IS DISTINCT FROM 'agent' THEN
    RAISE EXCEPTION 'agent_id must reference an agent in the same agency'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_viewings_agent_role ON viewings;
CREATE TRIGGER trg_viewings_agent_role
  BEFORE INSERT OR UPDATE OF agent_id, agency_id ON viewings
  FOR EACH ROW EXECUTE FUNCTION enforce_viewing_agent_role();

-- Minimal runtime privileges for app_user
GRANT SELECT ON agencies, users, audit_logs TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON properties, viewings TO app_user;
GRANT SELECT, INSERT, UPDATE ON magic_links TO app_user;
REVOKE ALL ON user_credentials FROM app_user, PUBLIC;
