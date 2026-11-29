-- ADR-097 PR 1. Optional module: a staff record that the Visit stage of a request is not needed, and its undo, plus one
-- customer read that returns stage names only. Additive only: one new append-only table, one guard function, one customer
-- read and one marker. No existing table, row, policy, grant, trigger or function body is changed; app.record_change(),
-- app.reject_rewrite(), customer.private_request_detail(uuid) and customer_private.request_result(uuid,uuid) are called,
-- never replaced.
-- The table follows app.route_pack_content (route-pack-migrations/0002): row security with a sample pair and a real-use pair
-- of policies, SELECT and INSERT only for the runtime, the reject_rewrite trigger and the record_change event. No column is
-- named status, role or revoked_at, so each event payload is the id, the version and revoked false only. The reason never
-- enters an event, the audit trail, the outbox or an error: every refusal below is fixed text.
-- The marker app.mission_stage_marks_installed() tells the application the module is present. It opens no gate and adds no
-- switch: nothing shows to a customer until a staff member writes a mark.
-- Rollback: rollback/0001_hide_mission_stage_marks.sql drops the marker and the customer read and the runtime INSERT grant;
-- the table and its rows stay.
DO $guard$ BEGIN
 IF to_regclass('app.mission') IS NULL
 OR to_regclass('app.mission_command') IS NULL
 OR to_regclass('app.mission_intake') IS NULL
 OR to_regclass('customer_private.owned_request') IS NULL
 OR to_regprocedure('customer.private_request_detail(uuid)') IS NULL
 OR to_regprocedure('customer.actor_id()') IS NULL
 OR to_regprocedure('customer_private.request_actor()') IS NULL
 OR to_regprocedure('customer_private.request_result(uuid,uuid)') IS NULL
 OR to_regprocedure('customer_private.workspace_member_current(uuid,uuid)') IS NULL
 OR to_regprocedure('app.real_use_allowed(uuid)') IS NULL
 OR to_regprocedure('app.tenant_processing_purpose(uuid)') IS NULL
 OR to_regprocedure('app.can_access(uuid,text,text)') IS NULL
 OR to_regprocedure('app.member_role(uuid)') IS NULL
 OR to_regprocedure('app.fresh_mfa()') IS NULL
 OR to_regprocedure('app.actor_id()') IS NULL
 OR to_regprocedure('app.reject_rewrite()') IS NULL
 OR to_regprocedure('app.record_change()') IS NULL
 THEN RAISE EXCEPTION 'Stage marks prerequisite functions are missing: install the customer real-use modules first'; END IF;
END $guard$;

CREATE TABLE app.mission_stage_mark(
 id uuid PRIMARY KEY,
 tenant_id uuid NOT NULL REFERENCES app.tenant(id),
 mission_id uuid NOT NULL,
 stage text NOT NULL CHECK(stage='visit'),
 mark text NOT NULL CHECK(mark IN ('not_needed','needed')),
 version integer NOT NULL CHECK(version>0),
 reason text NOT NULL CHECK(reason=btrim(reason) AND char_length(reason) BETWEEN 10 AND 500),
 command_id uuid NOT NULL,
 input_hash text NOT NULL CHECK(input_hash ~ '^[a-f0-9]{64}$'),
 created_by uuid NOT NULL REFERENCES identity.principal(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,id),
 -- Also the newest-mark index of every read and of the guard below.
 UNIQUE(tenant_id,mission_id,stage,version),
 -- Per workspace, so one workspace cannot probe the command ids of another.
 UNIQUE(tenant_id,command_id),
 FOREIGN KEY(tenant_id,mission_id) REFERENCES app.mission(tenant_id,id)
);

-- Runs as the inserting role, so its reads see only what that role may read. The lock puts two marks on one mission one
-- after the other; the share lock on the mission row waits for a status move committed meanwhile.
CREATE FUNCTION app.guard_mission_stage_mark() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE m record; newest record; visited boolean;
BEGIN
 IF NEW.created_at IS DISTINCT FROM now() THEN
  RAISE EXCEPTION 'Server-owned mark time required' USING ERRCODE='23514';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('mission-stage-mark:'||NEW.tenant_id::text||':'||NEW.mission_id::text,0));
 SELECT x.status,x.held_from INTO m FROM app.mission x WHERE x.tenant_id=NEW.tenant_id AND x.id=NEW.mission_id FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Mission access denied' USING ERRCODE='42501'; END IF;
 IF NEW.mark='not_needed' THEN
  visited:=m.status IN ('MEETINGS','CANCELLED') OR m.held_from IS NOT DISTINCT FROM 'MEETINGS'
   OR EXISTS(SELECT FROM app.mission_command c WHERE c.tenant_id=NEW.tenant_id AND c.mission_id=NEW.mission_id AND c.action='meetings');
  IF visited THEN
   RAISE EXCEPTION 'Visit took place or the mission is cancelled, so it cannot be marked not needed' USING ERRCODE='23514';
  END IF;
 END IF;
 SELECT k.mark,k.version INTO newest FROM app.mission_stage_mark k
  WHERE k.tenant_id=NEW.tenant_id AND k.mission_id=NEW.mission_id AND k.stage=NEW.stage ORDER BY k.version DESC LIMIT 1;
 IF NEW.mark='not_needed' AND newest.mark IS NOT DISTINCT FROM 'not_needed' THEN
  RAISE EXCEPTION 'Visit is already marked not needed' USING ERRCODE='23514';
 END IF;
 IF NEW.mark='needed' AND newest.mark IS DISTINCT FROM 'not_needed' THEN
  RAISE EXCEPTION 'Visit is not marked not needed' USING ERRCODE='23514';
 END IF;
 IF NEW.version<>coalesce(newest.version,0)+1 THEN
  RAISE EXCEPTION 'The stage mark changed meanwhile. Reload and try again' USING ERRCODE='40001';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION app.guard_mission_stage_mark() FROM PUBLIC;
CREATE TRIGGER guard BEFORE INSERT ON app.mission_stage_mark FOR EACH ROW EXECUTE FUNCTION app.guard_mission_stage_mark();
CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON app.mission_stage_mark FOR EACH ROW EXECUTE FUNCTION app.reject_rewrite();
CREATE TRIGGER event AFTER INSERT ON app.mission_stage_mark FOR EACH ROW EXECUTE FUNCTION app.record_change();
ALTER TABLE app.mission_stage_mark ENABLE ROW LEVEL SECURITY;
-- Every staff role that can read the mission reads the marks and their reasons; owner, admin and operator add them, with a
-- fresh authenticator check, in their own name.
CREATE POLICY read ON app.mission_stage_mark FOR SELECT TO corridra_runtime USING(app.can_access(tenant_id,'INTERNAL','synthetic_validation'));
CREATE POLICY add ON app.mission_stage_mark FOR INSERT TO corridra_runtime WITH CHECK(app.can_access(tenant_id,'INTERNAL','synthetic_validation') AND app.member_role(tenant_id) IN ('owner','admin','operator') AND app.fresh_mfa() AND created_by=app.actor_id());
CREATE POLICY real_use_read ON app.mission_stage_mark FOR SELECT TO corridra_runtime USING(app.real_use_allowed(tenant_id) AND app.can_access(tenant_id,'INTERNAL',app.tenant_processing_purpose(tenant_id)));
CREATE POLICY real_use_add ON app.mission_stage_mark FOR INSERT TO corridra_runtime WITH CHECK(app.real_use_allowed(tenant_id) AND app.can_access(tenant_id,'INTERNAL',app.tenant_processing_purpose(tenant_id)) AND app.member_role(tenant_id) IN ('owner','admin','operator') AND app.fresh_mfa() AND created_by=app.actor_id());
REVOKE ALL ON app.mission_stage_mark FROM PUBLIC,corridra_auth,corridra_runtime;
GRANT SELECT,INSERT ON app.mission_stage_mark TO corridra_runtime;

-- Signed-in customer. Which stages of one request are marked not needed: stage names only, never the reason, person, time,
-- version or any staff id. The gate is that of customer.private_request_detail: the request actor, a current member of the
-- request's workspace, then request_result (ownership, revocation and the receipt retention check). Not available answers
-- no stage. The customer workspace and the mission workspace must be on the same side, and the Visit rule of the guard
-- above is applied again here, so a mark made before the visit stage was entered stops showing by itself.
CREATE FUNCTION customer.request_stage_marks(resource uuid) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=customer_private.request_actor(); owned customer_private.owned_request; result jsonb; marked boolean:=false;
BEGIN
 IF resource IS NULL THEN RAISE EXCEPTION 'Request reference required' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT FROM customer_private.owned_request o WHERE o.id=resource AND o.principal_id=actor AND customer_private.workspace_member_current(o.workspace_id,actor))
 THEN RAISE EXCEPTION 'Private request unavailable' USING ERRCODE='42501'; END IF;
 result:=customer_private.request_result(resource,actor);
 IF (result->>'available')::boolean IS TRUE THEN
  SELECT * INTO owned FROM customer_private.owned_request WHERE id=resource AND principal_id=actor;
  IF EXISTS(SELECT FROM app.mission_intake i WHERE i.tenant_id=owned.mission_tenant_id AND i.id=owned.mission_id AND i.retention_until>clock_timestamp())
   AND (SELECT w.synthetic FROM app.tenant w WHERE w.id=owned.workspace_id)=(SELECT w.synthetic FROM app.tenant w WHERE w.id=owned.mission_tenant_id) THEN
   SELECT k.mark='not_needed' INTO marked FROM app.mission_stage_mark k
    WHERE k.tenant_id=owned.mission_tenant_id AND k.mission_id=owned.mission_id AND k.stage='visit' ORDER BY k.version DESC LIMIT 1;
   marked:=coalesce(marked,false)
    AND EXISTS(SELECT FROM app.mission x WHERE x.tenant_id=owned.mission_tenant_id AND x.id=owned.mission_id
     AND x.status NOT IN ('MEETINGS','CANCELLED') AND x.held_from IS DISTINCT FROM 'MEETINGS')
    AND NOT EXISTS(SELECT FROM app.mission_command c WHERE c.tenant_id=owned.mission_tenant_id AND c.mission_id=owned.mission_id AND c.action='meetings');
  END IF;
 END IF;
 IF customer.actor_id() IS DISTINCT FROM actor THEN
  RAISE EXCEPTION 'Customer request access expired' USING ERRCODE='42501';
 END IF;
 RETURN jsonb_build_object('notNeeded',CASE WHEN marked THEN '["visit"]'::jsonb ELSE '[]'::jsonb END);
END $$;
REVOKE ALL ON FUNCTION customer.request_stage_marks(uuid) FROM PUBLIC,corridra_auth;
GRANT EXECUTE ON FUNCTION customer.request_stage_marks(uuid) TO corridra_runtime;
-- The helpers are definers owned by whoever installed them. The read above needs EXECUTE on each when its owner is another
-- role, as customer-real-use-migrations/0014 grants for the readers it replaces.
DO $grant$ DECLARE helper text; holder text:=pg_get_userbyid((SELECT p.proowner FROM pg_proc p WHERE p.oid='customer.request_stage_marks(uuid)'::regprocedure));
BEGIN
 FOREACH helper IN ARRAY ARRAY['customer.actor_id()','customer_private.request_actor()','customer_private.request_result(uuid,uuid)','customer_private.workspace_member_current(uuid,uuid)'] LOOP
  IF pg_get_userbyid((SELECT h.proowner FROM pg_proc h WHERE h.oid=to_regprocedure(helper)))<>holder THEN
   EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO %I',helper,holder);
  END IF;
 END LOOP;
END $grant$;

CREATE FUNCTION app.mission_stage_marks_installed() RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION app.mission_stage_marks_installed() FROM PUBLIC;
