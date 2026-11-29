-- ADR-094 D1 to D4 (Option D rows 8, 9, 10 and 12). Team assignment, service targets, next-action versions, the intake
-- placeholder flag and count-only Today reads. Additive only: four new append-only tables, ten new functions and one new
-- refusal trigger on app.mission. No existing table, row, policy, grant or function body is changed; app.fresh_mfa() and
-- its five-minute rule are read, never changed. Rollback: revert the application (every function here is inert without
-- a caller); the one trigger that can refuse (mission_target_due) refuses only while a service target exists, and a
-- reviewed forward migration may drop it.
DO $guard$ BEGIN
 IF to_regclass('app.mission') IS NULL
 OR to_regclass('app.mission_command') IS NULL
 OR to_regclass('app.mission_intake') IS NULL
 OR to_regclass('app.intake_destination') IS NULL
 OR to_regclass('customer_private.real_use_configuration') IS NULL
 OR to_regprocedure('app.mission_owners(uuid)') IS NULL
 OR to_regprocedure('app.member_role(uuid)') IS NULL
 OR to_regprocedure('app.can_access(uuid,text,text)') IS NULL
 OR to_regprocedure('app.fresh_mfa()') IS NULL
 OR to_regprocedure('app.actor_id()') IS NULL
 OR to_regprocedure('app.real_use_allowed(uuid)') IS NULL
 OR to_regprocedure('app.tenant_is_synthetic(uuid)') IS NULL
 OR to_regprocedure('app.tenant_processing_purpose(uuid)') IS NULL
 OR to_regprocedure('app.reject_rewrite()') IS NULL
 OR to_regprocedure('app.record_change()') IS NULL
 THEN RAISE EXCEPTION 'Install the real-use modules first'; END IF;
END $guard$;

-- The staff side every function below checks first: a person signed in with a live session, a member of the workspace
-- named in the session with a role, under the workspace's processing purpose, on a sample workspace or on a real one
-- while real use is allowed. It returns the role, or refuses. It never reads or changes the authenticator check.
CREATE FUNCTION app.assignment_actor_role() RETURNS text
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t uuid:=NULLIF(current_setting('corridra.tenant_id',true),'')::uuid; r text;
BEGIN
 IF app.actor_id() IS NULL OR t IS NULL OR NOT coalesce(app.can_access(t,'INTERNAL',app.tenant_processing_purpose(t)),false)
  OR NOT EXISTS(SELECT FROM app.tenant w WHERE w.id=t AND (w.synthetic OR app.real_use_allowed(w.id))) THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 r:=app.member_role(t);
 IF r IS NULL THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 RETURN r;
END $$;

-- One bulk assignment: who, which command, the new owner, the reason and the items exactly as given (ids and versions).
CREATE TABLE app.mission_assignment_batch (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES app.tenant(id),
 actor_id uuid NOT NULL REFERENCES identity.principal(id), command_id uuid NOT NULL,
 input_hash text NOT NULL CHECK(input_hash ~ '^[a-f0-9]{64}$'),
 new_owner_id uuid NOT NULL REFERENCES identity.principal(id),
 reason text NOT NULL CHECK(length(reason) BETWEEN 10 AND 500),
 items jsonb NOT NULL CHECK(jsonb_typeof(items)='array' AND jsonb_array_length(items) BETWEEN 1 AND 50),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(actor_id,command_id), UNIQUE(tenant_id,id)
);
-- One decided item of a batch. A mission that is not in this workspace is NOT_FOUND and carries no mission reference.
CREATE TABLE app.mission_assignment_result (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, batch_id uuid NOT NULL,
 position integer NOT NULL CHECK(position BETWEEN 1 AND 50), mission_id uuid,
 expected_version integer NOT NULL CHECK(expected_version>0),
 outcome text NOT NULL CHECK(outcome IN ('ASSIGNED','STALE','CLOSED','UNCHANGED','REFUSED','NOT_FOUND')),
 previous_owner_id uuid REFERENCES identity.principal(id), version integer CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((outcome='NOT_FOUND') = (mission_id IS NULL) AND (outcome='NOT_FOUND') = (version IS NULL)),
 CHECK((outcome='ASSIGNED') = (previous_owner_id IS NOT NULL)),
 UNIQUE(batch_id,position),
 FOREIGN KEY(tenant_id,batch_id) REFERENCES app.mission_assignment_batch(tenant_id,id),
 FOREIGN KEY(tenant_id,mission_id) REFERENCES app.mission(tenant_id,id)
);
CREATE INDEX mission_assignment_result_mission ON app.mission_assignment_result(tenant_id,mission_id);
-- A service target (commitment time): one version per change, never rewritten.
CREATE TABLE app.mission_service_target (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, mission_id uuid NOT NULL,
 version integer NOT NULL CHECK(version>0), target_at timestamptz NOT NULL,
 reason text NOT NULL CHECK(length(reason) BETWEEN 10 AND 500),
 set_by uuid NOT NULL REFERENCES identity.principal(id), command_id uuid NOT NULL,
 input_hash text NOT NULL CHECK(input_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(tenant_id,mission_id,version), UNIQUE(set_by,command_id),
 FOREIGN KEY(tenant_id,mission_id) REFERENCES app.mission(tenant_id,id)
);
-- A change of the next action and its due date on its own: one version per mission version it produced.
CREATE TABLE app.mission_next_action_version (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, mission_id uuid NOT NULL,
 mission_version integer NOT NULL CHECK(mission_version>1),
 next_action text NOT NULL CHECK(length(next_action) BETWEEN 3 AND 300), due_at timestamptz NOT NULL,
 reason text NOT NULL CHECK(length(reason) BETWEEN 3 AND 500),
 set_by uuid NOT NULL REFERENCES identity.principal(id), command_id uuid NOT NULL,
 input_hash text NOT NULL CHECK(input_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(tenant_id,mission_id,mission_version), UNIQUE(set_by,command_id),
 FOREIGN KEY(tenant_id,mission_id) REFERENCES app.mission(tenant_id,id)
);
CREATE INDEX mission_service_target_mission ON app.mission_service_target(tenant_id,mission_id,version DESC);

-- Append only, the same way for all four: nothing is updated or deleted, and each new row is one event (ids and versions
-- only, never words). Staff of the workspace read them like app.mission_command; nobody writes them except the functions
-- below.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['mission_assignment_batch','mission_assignment_result','mission_service_target','mission_next_action_version'] LOOP
  EXECUTE format('CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON app.%I FOR EACH ROW EXECUTE FUNCTION app.reject_rewrite()',t);
  EXECUTE format('CREATE TRIGGER event AFTER INSERT ON app.%I FOR EACH ROW EXECUTE FUNCTION app.record_change()',t);
  EXECUTE format('ALTER TABLE app.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON app.%I FROM PUBLIC,corridra_runtime,corridra_auth',t);
  EXECUTE format('CREATE POLICY read ON app.%I FOR SELECT TO corridra_runtime USING((app.tenant_is_synthetic(tenant_id) OR app.real_use_allowed(tenant_id)) AND app.can_access(tenant_id,''INTERNAL'',app.tenant_processing_purpose(tenant_id)))',t);
  EXECUTE format('GRANT SELECT ON app.%I TO corridra_runtime',t);
 END LOOP;
END $$;

-- ADR-094 D3: while a mission has a service target, no path may move its due date later and past the newest target. With
-- no target row this trigger changes nothing. A due date that stays, moves earlier or is resent as read (an existing
-- command sends back the due date it read, to the millisecond) is never refused, and neither is closing or cancelling a
-- mission, so a mission already past its commitment can still be moved on or ended. Named so it runs after mission_guard.
CREATE FUNCTION app.guard_mission_target_due() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE target timestamptz;
BEGIN
 IF NEW.due_at>OLD.due_at AND NEW.status NOT IN ('CLOSED','CANCELLED') THEN
  SELECT s.target_at INTO target FROM app.mission_service_target s WHERE s.tenant_id=NEW.tenant_id AND s.mission_id=NEW.id
   ORDER BY s.version DESC LIMIT 1;
  IF target IS NOT NULL AND NEW.due_at>target THEN
   RAISE EXCEPTION 'The due date is after the commitment. Ask an owner or admin to change the commitment.' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION app.guard_mission_target_due() FROM PUBLIC,corridra_runtime,corridra_auth;
CREATE TRIGGER mission_target_due BEFORE UPDATE ON app.mission FOR EACH ROW EXECUTE FUNCTION app.guard_mission_target_due();

-- ADR-094 D2. One bulk assignment by an owner or admin with a fresh authenticator check. Each item is decided on its own
-- (a subtransaction per item), in mission id order so two batches never wait on each other in a circle. The same command
-- with the same input answers the recorded result; the same command with any other input is refused.
CREATE FUNCTION app.bulk_assign_missions(command uuid,new_owner uuid,why text,items jsonb) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t uuid:=NULLIF(current_setting('corridra.tenant_id',true),'')::uuid; actor uuid:=app.actor_id(); r text;
 h text; old app.mission_assignment_batch; batch uuid; item record; m app.mission; result text; seen integer;
BEGIN
 r:=app.assignment_actor_role();
 IF r NOT IN ('owner','admin') THEN RAISE EXCEPTION 'Only an owner or admin can assign missions in bulk' USING ERRCODE='42501'; END IF;
 IF NOT app.fresh_mfa() THEN RAISE EXCEPTION 'Verify your authenticator again to continue' USING ERRCODE='42501'; END IF;
 -- The role is read again under a share lock, so a demotion or a removal committed meanwhile is refused here.
 PERFORM 1 FROM app.membership mm WHERE mm.tenant_id=t AND mm.user_id=actor AND mm.revoked_at IS NULL AND mm.role IN ('owner','admin') FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Only an owner or admin can assign missions in bulk' USING ERRCODE='42501'; END IF;
 why:=btrim(why);
 IF command IS NULL OR new_owner IS NULL OR why IS NULL OR length(why) NOT BETWEEN 10 AND 500 OR why ~ '[[:cntrl:]]'
  OR items IS NULL OR jsonb_typeof(items)<>'array' OR jsonb_array_length(items) NOT BETWEEN 1 AND 50
  OR EXISTS(SELECT FROM jsonb_array_elements(items) e WHERE jsonb_typeof(e)<>'object' OR e-ARRAY['missionId','expectedVersion']<>'{}'::jsonb
   OR jsonb_typeof(e->'missionId')<>'string' OR e->>'missionId' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   OR jsonb_typeof(e->'expectedVersion')<>'number' OR (e->>'expectedVersion') !~ '^[1-9][0-9]{0,8}$')
  OR (SELECT count(DISTINCT e->>'missionId') FROM jsonb_array_elements(items) e)<>jsonb_array_length(items)
 THEN RAISE EXCEPTION 'Check the assignment: a reason of 10 to 500 characters and 1 to 50 different missions' USING ERRCODE='22023'; END IF;
 h:=encode(sha256(convert_to(new_owner::text||'|'||why||'|'||items::text,'UTF8')),'hex');
 PERFORM pg_advisory_xact_lock(hashtext('corridra:bulk-assign:'||actor::text||':'||command::text));
 SELECT * INTO old FROM app.mission_assignment_batch b WHERE b.actor_id=actor AND b.command_id=command;
 IF FOUND THEN
  IF old.input_hash<>h OR old.tenant_id<>t THEN RAISE EXCEPTION 'This assignment was already sent with different details. Start again.' USING ERRCODE='23505'; END IF;
  RETURN app.assignment_batch_answer(old.id,true);
 END IF;
 IF NOT EXISTS(SELECT FROM app.mission_owners(t) o WHERE o.user_id=new_owner) THEN
  RAISE EXCEPTION 'Choose an active owner, admin or operator of this workspace' USING ERRCODE='23514';
 END IF;
 INSERT INTO app.mission_assignment_batch(tenant_id,actor_id,command_id,input_hash,new_owner_id,reason,items)
  VALUES(t,actor,command,h,new_owner,why,items) RETURNING id INTO batch;
 FOR item IN SELECT (e->>'missionId')::uuid AS mission_id,(e->>'expectedVersion')::integer AS expected,o::integer AS position
  FROM jsonb_array_elements(items) WITH ORDINALITY x(e,o) ORDER BY (e->>'missionId')::uuid LOOP
  SELECT * INTO m FROM app.mission WHERE tenant_id=t AND id=item.mission_id FOR UPDATE;
  IF NOT FOUND THEN
   INSERT INTO app.mission_assignment_result(tenant_id,batch_id,position,mission_id,expected_version,outcome)
    VALUES(t,batch,item.position,NULL,item.expected,'NOT_FOUND');
   CONTINUE;
  END IF;
  seen:=m.version;
  result:=CASE WHEN m.status IN ('CLOSED','CANCELLED') THEN 'CLOSED' WHEN m.version<>item.expected THEN 'STALE'
   WHEN m.owner_id=new_owner THEN 'UNCHANGED' ELSE 'ASSIGNED' END;
  IF result='ASSIGNED' THEN
   BEGIN
    UPDATE app.mission SET owner_id=new_owner,version=version+1,reason=why WHERE tenant_id=t AND id=m.id;
    INSERT INTO app.mission_command(id,tenant_id,mission_id,input_hash,reason,action,actor_id,resulting_version,details)
     VALUES(gen_random_uuid(),t,m.id,h,why,'bulk_assign',actor,m.version+1,
      jsonb_build_object('batchId',batch,'commandId',command,'previousOwnerId',m.owner_id,'ownerId',new_owner));
    seen:=m.version+1;
   EXCEPTION WHEN check_violation OR raise_exception THEN
    result:='REFUSED';
   END;
  END IF;
  INSERT INTO app.mission_assignment_result(tenant_id,batch_id,position,mission_id,expected_version,outcome,previous_owner_id,version)
   VALUES(t,batch,item.position,m.id,item.expected,result,CASE WHEN result='ASSIGNED' THEN m.owner_id END,seen);
 END LOOP;
 RETURN app.assignment_batch_answer(batch,false);
END $$;

-- The answer of one batch, in the order the items were given; also the replay of a retried command.
CREATE FUNCTION app.assignment_batch_answer(batch uuid,replayed boolean) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('batchId',b.id,'replayed',replayed,'results',coalesce((
  SELECT jsonb_agg(jsonb_build_object('missionId',b.items->(r.position-1)->>'missionId','outcome',r.outcome,'version',r.version) ORDER BY r.position)
  FROM app.mission_assignment_result r WHERE r.batch_id=b.id),'[]'::jsonb))
 FROM app.mission_assignment_batch b WHERE b.id=batch
$$;

-- ADR-094 D3. A service target set by an owner or admin, with a reason and the target version the person is looking at.
-- A stale version is answered with the current target and nothing is written. The mission itself is not changed.
CREATE FUNCTION app.set_mission_service_target(command uuid,chosen uuid,expected_target_version integer,target timestamptz,why text) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t uuid:=NULLIF(current_setting('corridra.tenant_id',true),'')::uuid; actor uuid:=app.actor_id(); r text;
 h text; m app.mission; old app.mission_service_target; head app.mission_service_target;
BEGIN
 r:=app.assignment_actor_role();
 IF r NOT IN ('owner','admin') THEN RAISE EXCEPTION 'Only an owner or admin can set a commitment' USING ERRCODE='42501'; END IF;
 why:=btrim(why);
 IF command IS NULL OR chosen IS NULL OR expected_target_version IS NULL OR expected_target_version<0 OR target IS NULL
  OR why IS NULL OR length(why) NOT BETWEEN 10 AND 500 OR why ~ '[[:cntrl:]]'
 THEN RAISE EXCEPTION 'Check the commitment: a time and a reason of 10 to 500 characters' USING ERRCODE='22023'; END IF;
 h:=encode(sha256(convert_to(chosen::text||'|'||expected_target_version::text||'|'||target::text||'|'||why,'UTF8')),'hex');
 SELECT * INTO m FROM app.mission WHERE tenant_id=t AND id=chosen FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Mission not found' USING ERRCODE='P0002'; END IF;
 SELECT * INTO old FROM app.mission_service_target s WHERE s.set_by=actor AND s.command_id=command;
 IF FOUND THEN
  IF old.input_hash<>h OR old.tenant_id<>t THEN RAISE EXCEPTION 'This commitment was already sent with different details. Start again.' USING ERRCODE='23505'; END IF;
  RETURN jsonb_build_object('state','saved','replayed',true,'targetVersion',old.version,'targetAt',old.target_at);
 END IF;
 IF m.status IN ('CLOSED','CANCELLED') THEN RAISE EXCEPTION 'This mission is closed' USING ERRCODE='23514'; END IF;
 SELECT * INTO head FROM app.mission_service_target s WHERE s.tenant_id=t AND s.mission_id=chosen ORDER BY s.version DESC LIMIT 1;
 IF coalesce(head.version,0)<>expected_target_version THEN
  RETURN jsonb_build_object('state','stale','targetVersion',coalesce(head.version,0),'targetAt',head.target_at);
 END IF;
 IF target<=now() OR target>now()+interval '366 days' THEN
  RAISE EXCEPTION 'Choose a commitment time in the future, at most one year ahead' USING ERRCODE='22023';
 END IF;
 INSERT INTO app.mission_service_target(tenant_id,mission_id,version,target_at,reason,set_by,command_id,input_hash)
  VALUES(t,chosen,expected_target_version+1,target,why,actor,command,h);
 INSERT INTO app.mission_command(id,tenant_id,mission_id,input_hash,reason,action,actor_id,resulting_version,details)
  VALUES(gen_random_uuid(),t,chosen,h,why,'service_target',actor,m.version,
   jsonb_build_object('commandId',command,'targetVersion',expected_target_version+1,'targetAt',target));
 RETURN jsonb_build_object('state','saved','replayed',false,'targetVersion',expected_target_version+1,'targetAt',target);
END $$;

-- ADR-094 D3. The next action and its due date changed on their own, by the mission's accountable owner or by an owner or
-- admin, with a reason and the mission version the person is looking at. Market, target profile, stage and owner stay.
CREATE FUNCTION app.set_mission_next_action(command uuid,chosen uuid,expected_version integer,action_words text,due timestamptz,why text) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t uuid:=NULLIF(current_setting('corridra.tenant_id',true),'')::uuid; actor uuid:=app.actor_id(); r text;
 h text; m app.mission; old app.mission_next_action_version;
BEGIN
 r:=app.assignment_actor_role();
 IF r NOT IN ('owner','admin','operator') THEN RAISE EXCEPTION 'Only the mission owner, an owner or an admin can change the next action' USING ERRCODE='42501'; END IF;
 why:=btrim(why); action_words:=btrim(action_words);
 IF command IS NULL OR chosen IS NULL OR expected_version IS NULL OR due IS NULL
  OR action_words IS NULL OR length(action_words) NOT BETWEEN 3 AND 300 OR action_words ~ '[[:cntrl:]]'
  OR why IS NULL OR length(why) NOT BETWEEN 3 AND 500 OR why ~ '[[:cntrl:]]'
 THEN RAISE EXCEPTION 'Check the next action: 3 to 300 characters, a due date and a reason' USING ERRCODE='22023'; END IF;
 h:=encode(sha256(convert_to(chosen::text||'|'||expected_version::text||'|'||action_words||'|'||due::text||'|'||why,'UTF8')),'hex');
 SELECT * INTO m FROM app.mission WHERE tenant_id=t AND id=chosen FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Mission not found' USING ERRCODE='P0002'; END IF;
 IF r='operator' AND m.owner_id<>actor THEN RAISE EXCEPTION 'Only the mission owner, an owner or an admin can change the next action' USING ERRCODE='42501'; END IF;
 SELECT * INTO old FROM app.mission_next_action_version v WHERE v.set_by=actor AND v.command_id=command;
 IF FOUND THEN
  IF old.input_hash<>h OR old.tenant_id<>t THEN RAISE EXCEPTION 'This next action was already sent with different details. Start again.' USING ERRCODE='23505'; END IF;
  RETURN jsonb_build_object('state','saved','replayed',true,'version',old.mission_version);
 END IF;
 IF m.status IN ('CLOSED','CANCELLED') THEN RAISE EXCEPTION 'This mission is closed' USING ERRCODE='23514'; END IF;
 IF m.version<>expected_version THEN
  RETURN jsonb_build_object('state','stale','version',m.version,'nextAction',m.next_action,'dueAt',m.due_at);
 END IF;
 IF due<=now() OR due>now()+interval '366 days' THEN
  RAISE EXCEPTION 'Choose a due date in the future, at most one year ahead' USING ERRCODE='22023';
 END IF;
 UPDATE app.mission SET next_action=action_words,due_at=due,reason=why,version=version+1 WHERE tenant_id=t AND id=chosen;
 INSERT INTO app.mission_next_action_version(tenant_id,mission_id,mission_version,next_action,due_at,reason,set_by,command_id,input_hash)
  VALUES(t,chosen,m.version+1,action_words,due,why,actor,command,h);
 INSERT INTO app.mission_command(id,tenant_id,mission_id,input_hash,reason,action,actor_id,resulting_version,details)
  VALUES(gen_random_uuid(),t,chosen,h,why,'next_action',actor,m.version+1,
   jsonb_build_object('commandId',command,'nextAction',action_words,'dueAt',due));
 RETURN jsonb_build_object('state','saved','replayed',false,'version',m.version+1);
END $$;

-- ADR-094 D1. Booleans and the commitment time only, for at most 100 missions the caller can read, never an identity.
-- Intake placeholder: the mission came in through intake (a service created it), it still has the intake owner that applied
-- when it was created, and no assign or bulk assignment was ever recorded for it (Guardian G76, Q5).
CREATE FUNCTION app.mission_assignment_flags(ids uuid[]) RETURNS TABLE(mission_id uuid,eligible_owner boolean,intake_placeholder boolean,held boolean,target_at timestamptz,target_breached boolean)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t uuid:=NULLIF(current_setting('corridra.tenant_id',true),'')::uuid; versions boolean:=to_regclass('customer_private.real_intake_owner_version') IS NOT NULL;
BEGIN
 PERFORM app.assignment_actor_role();
 IF ids IS NULL OR cardinality(ids)>100 THEN RAISE EXCEPTION 'Ask for at most 100 missions' USING ERRCODE='22023'; END IF;
 RETURN QUERY
 SELECT m.id,
  EXISTS(SELECT FROM app.mission_owners(t) o WHERE o.user_id=m.owner_id),
  (EXISTS(SELECT FROM identity.principal p WHERE p.id=m.created_by AND p.kind='service')
   AND NOT EXISTS(SELECT FROM app.mission_command c WHERE c.tenant_id=m.tenant_id AND c.mission_id=m.id AND c.action IN ('assign','bulk_assign'))
   AND m.owner_id IS NOT DISTINCT FROM (CASE WHEN i.notice_version='real-intake-2026-10-21-v1' THEN
     coalesce(CASE WHEN versions THEN app.real_intake_owner_at(m.created_at) END,(SELECT c.owner_id FROM customer_private.real_use_configuration c LIMIT 1))
    WHEN i.notice_version='synthetic-intake-2026-10-05-v1' THEN (SELECT d.owner_id FROM app.intake_destination d WHERE d.singleton) END)),
  m.status='ON_HOLD',
  s.target_at,
  CASE WHEN s.target_at IS NULL THEN NULL ELSE m.status NOT IN ('CLOSED','CANCELLED') AND (s.target_at<now() OR m.due_at>s.target_at) END
 FROM app.mission m
 JOIN app.mission_intake i ON i.tenant_id=m.tenant_id AND i.id=m.id
 LEFT JOIN LATERAL (SELECT x.target_at FROM app.mission_service_target x WHERE x.tenant_id=m.tenant_id AND x.mission_id=m.id ORDER BY x.version DESC LIMIT 1) s ON true
 WHERE m.tenant_id=t AND m.id=ANY(ids);
END $$;

-- The real intake owner that applied at a time: the newest owner version recorded by then (B11a), or none. Read only by
-- mission_assignment_flags, and only when that optional module is installed.
CREATE FUNCTION app.real_intake_owner_at(at timestamptz) RETURNS uuid
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE o uuid;
BEGIN
 IF to_regclass('customer_private.real_intake_owner_version') IS NULL THEN RETURN NULL; END IF;
 SELECT v.owner_id INTO o FROM customer_private.real_intake_owner_version v WHERE v.created_at<=at ORDER BY v.id DESC LIMIT 1;
 RETURN o;
END $$;

-- ADR-094 D1 and D4. Whole-team counts for Today, each from the same rule as its list, and null with a reason when the
-- role does not read that list or its module is not installed (never 0 in its place). Count-only metadata: numbers and
-- booleans, no words, names or identities, and no authenticator check by design (ADR-094 D4). Opening a queue, reading a
-- withdrawal's detail or acting on it keeps its own fresh check.
CREATE FUNCTION app.operator_today_counts() RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t uuid:=NULLIF(current_setting('corridra.tenant_id',true),'')::uuid; actor uuid:=app.actor_id(); r text;
 lead boolean; staff_side boolean; placeholders integer; breaches integer; erasure jsonb; problems jsonb; signals jsonb;
 versions boolean:=to_regclass('customer_private.real_intake_owner_version') IS NOT NULL;
BEGIN
 r:=app.assignment_actor_role();
 lead:=r IN ('owner','admin');
 SELECT w.synthetic INTO staff_side FROM app.tenant w WHERE w.id=t;
 SELECT count(*) FILTER (WHERE f.intake_placeholder),count(*) FILTER (WHERE f.target_breached) INTO placeholders,breaches
 FROM (SELECT
   (EXISTS(SELECT FROM identity.principal p WHERE p.id=m.created_by AND p.kind='service')
    AND NOT EXISTS(SELECT FROM app.mission_command c WHERE c.tenant_id=m.tenant_id AND c.mission_id=m.id AND c.action IN ('assign','bulk_assign'))
    AND m.owner_id IS NOT DISTINCT FROM (CASE WHEN i.notice_version='real-intake-2026-10-21-v1' THEN
      coalesce(CASE WHEN versions THEN app.real_intake_owner_at(m.created_at) END,(SELECT c.owner_id FROM customer_private.real_use_configuration c LIMIT 1))
     WHEN i.notice_version='synthetic-intake-2026-10-05-v1' THEN (SELECT d.owner_id FROM app.intake_destination d WHERE d.singleton) END)) AS intake_placeholder,
   coalesce((SELECT x.target_at<now() OR m.due_at>x.target_at FROM app.mission_service_target x WHERE x.tenant_id=m.tenant_id AND x.mission_id=m.id ORDER BY x.version DESC LIMIT 1),false) AS target_breached
  FROM app.mission m JOIN app.mission_intake i ON i.tenant_id=m.tenant_id AND i.id=m.id
  WHERE m.tenant_id=t AND m.status NOT IN ('CLOSED','CANCELLED')) f;
 IF NOT lead THEN erasure:=jsonb_build_object('n',NULL,'reason','role');
 ELSIF to_regclass('customer_private.erasure_request') IS NULL OR to_regprocedure('customer_private.erasure_in_scope(uuid)') IS NULL THEN
  erasure:=jsonb_build_object('n',NULL,'reason','not_installed');
 ELSE
  SELECT jsonb_build_object('n',count(*)) INTO erasure FROM customer_private.erasure_request r
   WHERE customer_private.erasure_in_scope(r.principal_id) AND (SELECT x.state FROM customer_private.erasure_status_event x WHERE x.request_id=r.id ORDER BY x.seq DESC LIMIT 1) IN ('received','in_progress');
 END IF;
 IF NOT lead THEN problems:=jsonb_build_object('n',NULL,'reason','role');
 ELSIF to_regclass('customer_private.problem_report') IS NULL OR to_regprocedure('customer_private.problem_report_in_scope(uuid)') IS NULL THEN
  problems:=jsonb_build_object('n',NULL,'reason','not_installed');
 ELSE
  SELECT jsonb_build_object('n',count(*)) INTO problems FROM customer_private.problem_report r
   WHERE customer_private.problem_report_in_scope(r.id) AND (SELECT x.state FROM customer_private.problem_report_status_event x WHERE x.report_id=r.id ORDER BY x.seq DESC LIMIT 1) IN ('received','in_review');
 END IF;
 -- Missions whose customer withdrew the request behind them right now (the newest event of each request decides). Owners and
 -- admins see every such mission of the workspace; an operator sees only the missions they own (Guardian G76, Q7). Ids only.
 IF r NOT IN ('owner','admin','operator') THEN signals:=jsonb_build_object('ids',NULL,'reason','role');
 ELSIF to_regclass('customer_private.request_withdrawal_event') IS NULL OR to_regclass('customer_private.owned_request') IS NULL OR to_regclass('customer_private.request_revocation') IS NULL THEN
  signals:=jsonb_build_object('ids',NULL,'reason','not_installed');
 ELSE
  SELECT jsonb_build_object('ids',coalesce(jsonb_agg(DISTINCT l.mission_id),'[]'::jsonb)) INTO signals FROM (
    SELECT DISTINCT ON (e.request_id) o.mission_id,e.state FROM customer_private.request_withdrawal_event e
    JOIN customer_private.owned_request o ON o.id=e.request_id
    JOIN app.mission m ON m.tenant_id=o.mission_tenant_id AND m.id=o.mission_id
    WHERE o.mission_tenant_id=t AND (SELECT w.synthetic FROM app.tenant w WHERE w.id=o.workspace_id)=staff_side
     AND (lead OR m.owner_id=actor)
     AND NOT EXISTS(SELECT FROM customer_private.request_revocation v WHERE v.request_id=e.request_id)
    ORDER BY e.request_id,e.seq DESC) l WHERE l.state='withdrawn';
 END IF;
 RETURN jsonb_build_object('role',r,'placeholderMissions',CASE WHEN lead THEN to_jsonb(placeholders) END,
  'targetBreaches',breaches,'erasureOpen',erasure,'problemReportsOpen',problems,'withdrawalSignals',signals);
END $$;

-- ADR-094 D4 and Guardian G76 Q7 for one mission: whether the customer withdrew the request behind it right now. The
-- answer is read from withdrawalSignals of app.operator_today_counts, so the rule is written once (the newest event of each
-- request decides; a revoked request gives no signal; an operator's signals cover only the missions they own). True or
-- false only for an owner or admin, or for an operator on a mission they own; NULL when it cannot be said: another role, an
-- operator on a mission someone else owns, a mission not in this workspace, or the withdrawal module not installed. A
-- boolean only: no date, no reason, no identity, and no authenticator check by design.
CREATE FUNCTION app.mission_withdrawal_requested(chosen uuid) RETURNS boolean
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t uuid:=NULLIF(current_setting('corridra.tenant_id',true),'')::uuid; actor uuid:=app.actor_id(); r text;
 m app.mission; ids jsonb;
BEGIN
 r:=app.assignment_actor_role();
 IF chosen IS NULL OR r NOT IN ('owner','admin','operator') THEN RETURN NULL; END IF;
 SELECT * INTO m FROM app.mission x WHERE x.tenant_id=t AND x.id=chosen;
 IF NOT FOUND OR (r='operator' AND m.owner_id IS DISTINCT FROM actor) THEN RETURN NULL; END IF;
 ids:=app.operator_today_counts()->'withdrawalSignals'->'ids';
 IF ids IS NULL OR jsonb_typeof(ids)<>'array' THEN RETURN NULL; END IF;
 RETURN ids ? chosen::text;
END $$;

REVOKE ALL ON FUNCTION app.assignment_actor_role(),app.bulk_assign_missions(uuid,uuid,text,jsonb),app.assignment_batch_answer(uuid,boolean),
 app.set_mission_service_target(uuid,uuid,integer,timestamptz,text),app.set_mission_next_action(uuid,uuid,integer,text,timestamptz,text),
 app.mission_assignment_flags(uuid[]),app.real_intake_owner_at(timestamptz),app.operator_today_counts(),
 app.mission_withdrawal_requested(uuid) FROM PUBLIC,corridra_runtime,corridra_auth;
GRANT EXECUTE ON FUNCTION app.bulk_assign_missions(uuid,uuid,text,jsonb),app.set_mission_service_target(uuid,uuid,integer,timestamptz,text),
 app.set_mission_next_action(uuid,uuid,integer,text,timestamptz,text),app.mission_assignment_flags(uuid[]),app.operator_today_counts(),
 app.mission_withdrawal_requested(uuid) TO corridra_runtime;
