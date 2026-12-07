CREATE OR REPLACE FUNCTION touch_viewings_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_viewings_updated_at ON viewings;
CREATE TRIGGER trg_viewings_updated_at
  BEFORE UPDATE ON viewings
  FOR EACH ROW EXECUTE FUNCTION touch_viewings_updated_at();

CREATE OR REPLACE FUNCTION audit_and_notify_viewing_change() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_type text;
  v_actor_user_id uuid;
  v_actor_name text;
  v_actor_role text;
  v_action text;
  v_landlord_id uuid;
  v_before jsonb;
  v_after jsonb;
BEGIN
  v_actor_type := COALESCE(NULLIF(current_setting('app.actor_type', true), ''), 'user');
  v_actor_user_id := app_user_id();

  IF v_actor_type = 'applicant' THEN
    v_actor_user_id := NULL;
    v_actor_name := COALESCE(NULLIF(current_setting('app.actor_label', true), ''), NEW.applicant_name);
    v_actor_role := 'applicant';
  ELSIF v_actor_user_id IS NOT NULL THEN
    SELECT u.full_name, u.role
    INTO v_actor_name, v_actor_role
    FROM users u
    WHERE u.id = v_actor_user_id;

    IF v_actor_name IS NULL THEN
      v_actor_name := COALESCE(NULLIF(current_setting('app.actor_label', true), ''), 'Unknown User');
      v_actor_role := COALESCE(app_user_role(), 'user');
    END IF;
  ELSE
    v_actor_type := 'system';
    v_actor_name := COALESCE(NULLIF(current_setting('app.actor_label', true), ''), 'System Seed');
    v_actor_role := 'system';
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_action := 'viewing.created';
    v_before := NULL;
  ELSE
    v_before := jsonb_build_object(
      'property_id', OLD.property_id,
      'agent_id', OLD.agent_id,
      'starts_at', OLD.starts_at,
      'ends_at', OLD.ends_at,
      'status', OLD.status,
      'notes', OLD.notes
    );

    IF OLD.status IS DISTINCT FROM 'cancelled' AND NEW.status = 'cancelled' THEN
      v_action := 'viewing.cancelled';
    ELSIF OLD.starts_at IS DISTINCT FROM NEW.starts_at
       OR OLD.ends_at IS DISTINCT FROM NEW.ends_at
       OR OLD.agent_id IS DISTINCT FROM NEW.agent_id THEN
      v_action := 'viewing.rescheduled';
    ELSIF OLD.status IS DISTINCT FROM 'confirmed' AND NEW.status = 'confirmed' THEN
      v_action := 'viewing.confirmed';
    ELSE
      v_action := 'viewing.updated';
    END IF;
  END IF;

  v_after := jsonb_build_object(
    'property_id', NEW.property_id,
    'agent_id', NEW.agent_id,
    'applicant_name', NEW.applicant_name,
    'starts_at', NEW.starts_at,
    'ends_at', NEW.ends_at,
    'status', NEW.status,
    'notes', NEW.notes
  );

  INSERT INTO audit_logs (
    agency_id,
    viewing_id,
    actor_type,
    actor_user_id,
    actor_name,
    actor_role,
    action,
    before_state,
    after_state
  ) VALUES (
    NEW.agency_id,
    NEW.id,
    v_actor_type,
    v_actor_user_id,
    v_actor_name,
    v_actor_role,
    v_action,
    v_before,
    v_after
  );

  SELECT p.landlord_id INTO v_landlord_id
  FROM properties p
  WHERE p.id = NEW.property_id;

  PERFORM pg_notify(
    'viewing_changes',
    json_build_object(
      'agencyId', NEW.agency_id,
      'agentId', NEW.agent_id,
      'propertyId', NEW.property_id,
      'landlordId', v_landlord_id,
      'viewingId', NEW.id,
      'action', v_action,
      'status', NEW.status,
      'startsAt', NEW.starts_at,
      'endsAt', NEW.ends_at
    )::text
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_viewings_audit_notify ON viewings;
CREATE TRIGGER trg_viewings_audit_notify
  AFTER INSERT OR UPDATE ON viewings
  FOR EACH ROW EXECUTE FUNCTION audit_and_notify_viewing_change();
