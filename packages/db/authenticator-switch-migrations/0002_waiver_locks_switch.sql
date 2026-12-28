-- ADR-100. The waiver reads the switch with a row lock, so a sign-in that overlaps a change waits for it, and a change
-- waits for sign-ins already in flight. Without it a session could keep a waiver after the switch was turned back on.
CREATE OR REPLACE FUNCTION identity.waive_authenticator() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE wanted boolean;
BEGIN
 SELECT s.required INTO wanted FROM identity.authenticator_switch s FOR SHARE;
 IF wanted IS FALSE THEN
  INSERT INTO identity.assurance(session_id,verified_at,method) VALUES(NEW.id,'infinity','waived')
  ON CONFLICT(session_id) DO UPDATE SET verified_at=EXCLUDED.verified_at,method=EXCLUDED.method;
 END IF;
 RETURN NEW;
END $$;
