-- Security-definer RPCs that expose strictly scoped operations without opening direct table access

CREATE OR REPLACE FUNCTION authenticate_user_lookup(p_email text)
RETURNS TABLE (
  id uuid,
  agency_id uuid,
  agency_name text,
  agency_slug text,
  agency_timezone text,
  role text,
  full_name text,
  email text,
  password_hash text,
  work_start_time text,
  work_end_time text,
  work_days int[]
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    u.id,
    u.agency_id,
    a.name AS agency_name,
    a.slug AS agency_slug,
    a.timezone AS agency_timezone,
    u.role,
    u.full_name,
    u.email,
    uc.password_hash,
    to_char(u.work_start_time, 'HH24:MI') AS work_start_time,
    to_char(u.work_end_time, 'HH24:MI') AS work_end_time,
    u.work_days
  FROM users u
  JOIN agencies a ON a.id = u.agency_id
  JOIN user_credentials uc ON uc.user_id = u.id
  WHERE LOWER(u.email) = LOWER(TRIM(p_email))
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION list_demo_accounts()
RETURNS TABLE (
  email text,
  full_name text,
  role text,
  agency_name text,
  agency_slug text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    u.email,
    u.full_name,
    u.role,
    a.name AS agency_name,
    a.slug AS agency_slug
  FROM users u
  JOIN agencies a ON a.id = u.agency_id
  WHERE u.is_demo = true
  ORDER BY
    a.name ASC,
    CASE u.role
      WHEN 'agency_admin' THEN 1
      WHEN 'agent' THEN 2
      WHEN 'landlord' THEN 3
      ELSE 4
    END,
    u.full_name ASC;
$$;

CREATE OR REPLACE FUNCTION get_agent_display_name(p_agent_id uuid)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.full_name
  FROM users u
  WHERE u.id = p_agent_id
    AND u.agency_id = app_agency_id()
  LIMIT 1;
$$;

-- Non-PII property busy slots so an Agent can check property availability without seeing another Agent's diary
CREATE OR REPLACE FUNCTION get_property_busy_slots(
  p_property_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
RETURNS TABLE (
  starts_at timestamptz,
  ends_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT v.starts_at, v.ends_at
  FROM viewings v
  JOIN properties p ON p.id = v.property_id
  WHERE v.property_id = p_property_id
    AND p.agency_id = app_agency_id()
    AND v.agency_id = app_agency_id()
    AND v.status <> 'cancelled'
    AND v.ends_at > p_from
    AND v.starts_at < p_to
  ORDER BY v.starts_at ASC;
$$;

-- Magic link inspection (minimal safe summary; never exposes agency/other-viewing internals)
CREATE OR REPLACE FUNCTION magic_link_inspect(p_token_hash text)
RETURNS TABLE (
  viewing_id uuid,
  agency_name text,
  agency_timezone text,
  property_title text,
  property_address text,
  property_postcode text,
  property_lat double precision,
  property_lng double precision,
  agent_first_name text,
  agent_work_start text,
  agent_work_end text,
  agent_work_days int[],
  applicant_name text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_revoked_at timestamptz;
  v_expires_at timestamptz;
BEGIN
  SELECT ml.revoked_at, ml.expires_at
  INTO v_revoked_at, v_expires_at
  FROM magic_links ml
  WHERE ml.token_hash = p_token_hash;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'MAGIC_LINK_INVALID' USING ERRCODE = 'P0001';
  END IF;

  IF v_revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'MAGIC_LINK_REVOKED' USING ERRCODE = 'P0001';
  END IF;

  IF v_expires_at <= now() THEN
    RAISE EXCEPTION 'MAGIC_LINK_EXPIRED' USING ERRCODE = 'P0001';
  END IF;

  RETURN QUERY
  SELECT
    v.id AS viewing_id,
    a.name AS agency_name,
    a.timezone AS agency_timezone,
    p.title AS property_title,
    p.address AS property_address,
    p.postcode AS property_postcode,
    p.lat AS property_lat,
    p.lng AS property_lng,
    split_part(u.full_name, ' ', 1) AS agent_first_name,
    to_char(u.work_start_time, 'HH24:MI') AS agent_work_start,
    to_char(u.work_end_time, 'HH24:MI') AS agent_work_end,
    u.work_days AS agent_work_days,
    v.applicant_name,
    v.starts_at,
    v.ends_at,
    v.status,
    ml.expires_at
  FROM magic_links ml
  JOIN viewings v ON v.id = ml.viewing_id
  JOIN agencies a ON a.id = v.agency_id
  JOIN properties p ON p.id = v.property_id
  JOIN users u ON u.id = v.agent_id
  WHERE ml.token_hash = p_token_hash;
END;
$$;

-- Non-PII busy windows for computing valid applicant reschedule slots
CREATE OR REPLACE FUNCTION magic_link_day_context(
  p_token_hash text,
  p_from timestamptz,
  p_to timestamptz
)
RETURNS TABLE (
  conflict_kind text,
  starts_at timestamptz,
  ends_at timestamptz,
  property_id uuid,
  lat double precision,
  lng double precision
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_viewing_id uuid;
  v_property_id uuid;
  v_agent_id uuid;
  v_revoked_at timestamptz;
  v_expires_at timestamptz;
  v_status text;
BEGIN
  SELECT ml.viewing_id, ml.revoked_at, ml.expires_at, v.property_id, v.agent_id, v.status
  INTO v_viewing_id, v_revoked_at, v_expires_at, v_property_id, v_agent_id, v_status
  FROM magic_links ml
  JOIN viewings v ON v.id = ml.viewing_id
  WHERE ml.token_hash = p_token_hash;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'MAGIC_LINK_INVALID' USING ERRCODE = 'P0001';
  END IF;

  IF v_revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'MAGIC_LINK_REVOKED' USING ERRCODE = 'P0001';
  END IF;

  IF v_expires_at <= now() THEN
    RAISE EXCEPTION 'MAGIC_LINK_EXPIRED' USING ERRCODE = 'P0001';
  END IF;

  IF v_status = 'cancelled' THEN
    RAISE EXCEPTION 'VIEWING_CANCELLED' USING ERRCODE = 'P0001';
  END IF;

  RETURN QUERY
  SELECT
    'property'::text AS conflict_kind,
    v.starts_at,
    v.ends_at,
    v.property_id,
    p.lat,
    p.lng
  FROM viewings v
  JOIN properties p ON p.id = v.property_id
  WHERE v.property_id = v_property_id
    AND v.id <> v_viewing_id
    AND v.status <> 'cancelled'
    AND v.ends_at > p_from
    AND v.starts_at < p_to
  UNION ALL
  SELECT
    'agent'::text AS conflict_kind,
    v.starts_at,
    v.ends_at,
    v.property_id,
    p.lat,
    p.lng
  FROM viewings v
  JOIN properties p ON p.id = v.property_id
  WHERE v.agent_id = v_agent_id
    AND v.id <> v_viewing_id
    AND v.status <> 'cancelled'
    AND v.ends_at > p_from
    AND v.starts_at < p_to;
END;
$$;

CREATE OR REPLACE FUNCTION magic_link_confirm(p_token_hash text)
RETURNS TABLE (
  viewing_id uuid,
  status text,
  starts_at timestamptz,
  ends_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ml_id uuid;
  v_viewing_id uuid;
  v_revoked_at timestamptz;
  v_expires_at timestamptz;
  v_status text;
  v_applicant_name text;
BEGIN
  SELECT ml.id, ml.viewing_id, ml.revoked_at, ml.expires_at, v.status, v.applicant_name
  INTO v_ml_id, v_viewing_id, v_revoked_at, v_expires_at, v_status, v_applicant_name
  FROM magic_links ml
  JOIN viewings v ON v.id = ml.viewing_id
  WHERE ml.token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'MAGIC_LINK_INVALID' USING ERRCODE = 'P0001';
  END IF;

  IF v_revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'MAGIC_LINK_REVOKED' USING ERRCODE = 'P0001';
  END IF;

  IF v_expires_at <= now() THEN
    RAISE EXCEPTION 'MAGIC_LINK_EXPIRED' USING ERRCODE = 'P0001';
  END IF;

  IF v_status = 'cancelled' THEN
    RAISE EXCEPTION 'VIEWING_CANCELLED' USING ERRCODE = 'P0001';
  END IF;

  PERFORM set_config('app.actor_type', 'applicant', true);
  PERFORM set_config('app.actor_label', v_applicant_name, true);

  UPDATE viewings
  SET status = 'confirmed'
  WHERE id = v_viewing_id;

  UPDATE magic_links
  SET last_used_at = now()
  WHERE id = v_ml_id;

  RETURN QUERY
  SELECT v.id, v.status, v.starts_at, v.ends_at
  FROM viewings v
  WHERE v.id = v_viewing_id;
END;
$$;

CREATE OR REPLACE FUNCTION magic_link_cancel(p_token_hash text)
RETURNS TABLE (
  viewing_id uuid,
  status text,
  starts_at timestamptz,
  ends_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ml_id uuid;
  v_viewing_id uuid;
  v_revoked_at timestamptz;
  v_expires_at timestamptz;
  v_status text;
  v_applicant_name text;
BEGIN
  SELECT ml.id, ml.viewing_id, ml.revoked_at, ml.expires_at, v.status, v.applicant_name
  INTO v_ml_id, v_viewing_id, v_revoked_at, v_expires_at, v_status, v_applicant_name
  FROM magic_links ml
  JOIN viewings v ON v.id = ml.viewing_id
  WHERE ml.token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'MAGIC_LINK_INVALID' USING ERRCODE = 'P0001';
  END IF;

  IF v_revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'MAGIC_LINK_REVOKED' USING ERRCODE = 'P0001';
  END IF;

  IF v_expires_at <= now() THEN
    RAISE EXCEPTION 'MAGIC_LINK_EXPIRED' USING ERRCODE = 'P0001';
  END IF;

  IF v_status = 'cancelled' THEN
    RAISE EXCEPTION 'VIEWING_CANCELLED' USING ERRCODE = 'P0001';
  END IF;

  PERFORM set_config('app.actor_type', 'applicant', true);
  PERFORM set_config('app.actor_label', v_applicant_name, true);

  UPDATE viewings
  SET status = 'cancelled'
  WHERE id = v_viewing_id;

  UPDATE magic_links
  SET last_used_at = now()
  WHERE id = v_ml_id;

  RETURN QUERY
  SELECT v.id, v.status, v.starts_at, v.ends_at
  FROM viewings v
  WHERE v.id = v_viewing_id;
END;
$$;

CREATE OR REPLACE FUNCTION magic_link_reschedule(
  p_token_hash text,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
RETURNS TABLE (
  viewing_id uuid,
  status text,
  starts_at timestamptz,
  ends_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ml_id uuid;
  v_viewing_id uuid;
  v_revoked_at timestamptz;
  v_expires_at timestamptz;
  v_status text;
  v_applicant_name text;
BEGIN
  IF p_ends_at - p_starts_at <> interval '30 minutes' THEN
    RAISE EXCEPTION 'INVALID_SLOT_DURATION' USING ERRCODE = 'P0001';
  END IF;

  SELECT ml.id, ml.viewing_id, ml.revoked_at, ml.expires_at, v.status, v.applicant_name
  INTO v_ml_id, v_viewing_id, v_revoked_at, v_expires_at, v_status, v_applicant_name
  FROM magic_links ml
  JOIN viewings v ON v.id = ml.viewing_id
  WHERE ml.token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'MAGIC_LINK_INVALID' USING ERRCODE = 'P0001';
  END IF;

  IF v_revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'MAGIC_LINK_REVOKED' USING ERRCODE = 'P0001';
  END IF;

  IF v_expires_at <= now() THEN
    RAISE EXCEPTION 'MAGIC_LINK_EXPIRED' USING ERRCODE = 'P0001';
  END IF;

  IF v_status = 'cancelled' THEN
    RAISE EXCEPTION 'VIEWING_CANCELLED' USING ERRCODE = 'P0001';
  END IF;

  PERFORM set_config('app.actor_type', 'applicant', true);
  PERFORM set_config('app.actor_label', v_applicant_name, true);

  UPDATE viewings
  SET
    starts_at = p_starts_at,
    ends_at = p_ends_at,
    status = 'confirmed'
  WHERE id = v_viewing_id;

  UPDATE magic_links
  SET last_used_at = now()
  WHERE id = v_ml_id;

  RETURN QUERY
  SELECT v.id, v.status, v.starts_at, v.ends_at
  FROM viewings v
  WHERE v.id = v_viewing_id;
END;
$$;

REVOKE ALL ON FUNCTION
  authenticate_user_lookup(text),
  list_demo_accounts(),
  get_agent_display_name(uuid),
  get_property_busy_slots(uuid, timestamptz, timestamptz),
  magic_link_inspect(text),
  magic_link_day_context(text, timestamptz, timestamptz),
  magic_link_confirm(text),
  magic_link_cancel(text),
  magic_link_reschedule(text, timestamptz, timestamptz)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
  authenticate_user_lookup(text),
  list_demo_accounts(),
  get_agent_display_name(uuid),
  get_property_busy_slots(uuid, timestamptz, timestamptz),
  magic_link_inspect(text),
  magic_link_day_context(text, timestamptz, timestamptz),
  magic_link_confirm(text),
  magic_link_cancel(text),
  magic_link_reschedule(text, timestamptz, timestamptz)
TO app_user;
