-- ADR-100. One platform switch for the staff authenticator. Installed, it says "required", so nothing changes.
-- While it says "not required", every team session is recorded as already verified, so every existing database check
-- that reads identity.assurance keeps its own text and passes. Turning it back on ends those sessions.
-- The session's own expiry, the account's disabled state, roles and row rules are not touched.
DO $pre$ BEGIN
 IF to_regclass('identity.assurance') IS NULL OR to_regclass('identity.session') IS NULL
 THEN RAISE EXCEPTION 'Install the base schema first'; END IF;
END $pre$;

CREATE TABLE identity.authenticator_switch (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 required boolean NOT NULL DEFAULT true,
 reason text NOT NULL CHECK(length(reason) BETWEEN 10 AND 500),
 changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO identity.authenticator_switch(reason) VALUES('Installed: the authenticator stays required');
REVOKE ALL ON identity.authenticator_switch FROM PUBLIC,corridra_runtime,corridra_auth;

-- A waived check is its own method, so it is never mistaken for a real code, and only it may carry no time limit.
ALTER TABLE identity.assurance DROP CONSTRAINT assurance_method_check, DROP CONSTRAINT assurance_verified_at_check;
ALTER TABLE identity.assurance
 ADD CONSTRAINT assurance_method_check CHECK(method IN ('totp','passkey','waived')),
 ADD CONSTRAINT assurance_verified_at_check CHECK(method='waived' OR verified_at<=now()+interval '5 seconds');

CREATE FUNCTION identity.authenticator_required() RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce((SELECT s.required FROM identity.authenticator_switch s),true)
$$;

CREATE FUNCTION identity.waive_authenticator() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NOT identity.authenticator_required() THEN
  INSERT INTO identity.assurance(session_id,verified_at,method) VALUES(NEW.id,'infinity','waived')
  ON CONFLICT(session_id) DO UPDATE SET verified_at=EXCLUDED.verified_at,method=EXCLUDED.method;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER waive_authenticator AFTER INSERT ON identity.session
 FOR EACH ROW EXECUTE FUNCTION identity.waive_authenticator();

-- Database owner only. No request handler can call it.
CREATE FUNCTION identity.set_authenticator_required(wanted boolean,why text) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF wanted IS NULL OR why IS NULL OR length(btrim(why)) NOT BETWEEN 10 AND 500 THEN
  RAISE EXCEPTION 'Say true or false and give a reason of 10 to 500 characters' USING ERRCODE='22023'; END IF;
 UPDATE identity.authenticator_switch SET required=wanted,reason=btrim(why),changed_at=clock_timestamp();
 IF wanted THEN
  DELETE FROM identity.session s USING identity.assurance a WHERE a.session_id=s.id AND a.method='waived';
 ELSE
  INSERT INTO identity.assurance(session_id,verified_at,method)
   SELECT s.id,'infinity','waived' FROM identity.session s WHERE s."expiresAt">now()
  ON CONFLICT(session_id) DO UPDATE SET verified_at=EXCLUDED.verified_at,method=EXCLUDED.method;
 END IF;
 RETURN wanted;
END $$;

REVOKE ALL ON FUNCTION identity.authenticator_required(),identity.waive_authenticator(),
 identity.set_authenticator_required(boolean,text) FROM PUBLIC,corridra_runtime,corridra_auth;
GRANT EXECUTE ON FUNCTION identity.authenticator_required() TO corridra_auth;
