-- ADR-098: a customer can write to the team about a request they sent, ask a question for free, and attach files; the team
-- reads them. Optional module: installing it changes nothing anyone can see, because its control starts closed and only an
-- offline schema-owner operation opens it. Additive only: no existing table, policy, trigger, function or grant is changed.
-- Every record is append-only (app.reject_rewrite). Every table has row level security on and no grant to anyone: the only
-- access is through the SECURITY DEFINER functions below, which take the actor from customer_private.request_actor() (the
-- signed-in session) and never from an argument. An unknown request, a request that is not yours, a revoked request and a
-- malformed id all raise the same 42501 'Request is not available'. A withdrawn request can still be written to; a revoked
-- one cannot. Files are stored outside the database; only references, a size, a type and a SHA-256 are kept here, and
-- scan_status is the constant 'BYPASSED' (ADR-056: scanning is deferred, so nothing is ever called scanned or clean).
-- Events and the audit trail hold ids and a type, never the words, a file name or a withdrawal reason.
-- The team's own replies stay in app.mission_reply, unchanged; the customer's thread reads them in place.
DO $guard$ BEGIN
 IF to_regprocedure('customer_private.real_admission_open()') IS NULL
 OR to_regprocedure('customer_private.request_actor()') IS NULL
 OR to_regprocedure('customer.actor_id()') IS NULL
 OR to_regprocedure('app.reject_rewrite()') IS NULL
 OR to_regclass('customer_private.owned_request') IS NULL
 OR to_regclass('customer_private.request_revocation') IS NULL
 OR to_regclass('customer_private.principal') IS NULL
 OR to_regclass('customer_private.configuration') IS NULL
 OR to_regclass('app.domain_event') IS NULL
 OR to_regclass('app.audit_event') IS NULL
 OR to_regclass('app.mission') IS NULL
 OR to_regclass('app.mission_reply') IS NULL
 OR to_regclass('app.mission_intake') IS NULL
 OR to_regclass('customer_private.request_withdrawal_event') IS NULL
 OR to_regprocedure('customer_private.request_withdrawal_open()') IS NULL
 OR to_regprocedure('app.actor_id()') IS NULL
 OR to_regprocedure('app.member_role(uuid)') IS NULL
 OR to_regprocedure('app.fresh_mfa()') IS NULL
 OR to_regprocedure('app.can_access(uuid,text,text)') IS NULL
 OR to_regprocedure('app.tenant_processing_purpose(uuid)') IS NULL
 OR to_regprocedure('app.real_use_allowed(uuid)') IS NULL
 OR to_regprocedure('app.mission_request_withdrawal(uuid)') IS NULL
 THEN RAISE EXCEPTION 'Request message prerequisites are missing'; END IF;
 IF to_regclass('customer_private.request_message') IS NOT NULL OR to_regclass('customer_private.request_message_control') IS NOT NULL THEN
  RAISE EXCEPTION 'Request messages are already present but not recorded';
 END IF;
END $guard$;

CREATE TABLE customer_private.request_message_control (
 version integer PRIMARY KEY CHECK(version>0),enabled boolean NOT NULL,
 executor_id uuid NOT NULL REFERENCES identity.principal(id),
 reason text NOT NULL CHECK(length(reason) BETWEEN 10 AND 500),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE customer_private.request_message_control ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON customer_private.request_message_control FROM PUBLIC,corridra_runtime,corridra_auth;
CREATE TRIGGER request_message_control_immutable BEFORE UPDATE OR DELETE ON customer_private.request_message_control
 FOR EACH ROW EXECUTE FUNCTION app.reject_rewrite();

-- Closed unless real admission is open AND the latest control row says enabled. No row means closed.
CREATE FUNCTION customer_private.request_message_open() RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT customer_private.real_admission_open()
 AND coalesce((SELECT enabled FROM customer_private.request_message_control ORDER BY version DESC LIMIT 1),false)
$$;
REVOKE ALL ON FUNCTION customer_private.request_message_open() FROM PUBLIC,corridra_runtime,corridra_auth;

-- The cut-over for the withdrawal reason (ADR-098 decision 7): one row, written once at install. Withdrawals recorded
-- before it keep their reason private to the customer. Nothing is shown until the control is opened as well.
CREATE TABLE customer_private.withdrawal_reason_share (
 id boolean PRIMARY KEY DEFAULT true CHECK(id),
 effective_from timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE customer_private.withdrawal_reason_share ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON customer_private.withdrawal_reason_share FROM PUBLIC,corridra_runtime,corridra_auth;
CREATE TRIGGER withdrawal_reason_share_immutable BEFORE UPDATE OR DELETE ON customer_private.withdrawal_reason_share
 FOR EACH ROW EXECUTE FUNCTION app.reject_rewrite();
INSERT INTO customer_private.withdrawal_reason_share(effective_from) VALUES(clock_timestamp());

CREATE TABLE customer_private.request_message (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 request_id uuid NOT NULL REFERENCES customer_private.owned_request(id),
 principal_id uuid NOT NULL REFERENCES customer_private.principal(id),
 kind text NOT NULL CHECK(kind IN ('message','question')),
 body text NOT NULL CHECK(length(body) BETWEEN 1 AND 4000 AND btrim(body)<>''),
 command_id uuid NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX request_message_request ON customer_private.request_message(request_id,seq);
ALTER TABLE customer_private.request_message ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON customer_private.request_message FROM PUBLIC,corridra_runtime,corridra_auth;
CREATE TRIGGER request_message_immutable BEFORE UPDATE OR DELETE ON customer_private.request_message
 FOR EACH ROW EXECUTE FUNCTION app.reject_rewrite();

-- A file is its own record, written after its bytes are in private storage. The path in storage is
-- message/<request id>/<file id>; storage_ref only names the store. No URL is kept. Type and size are held by checks.
CREATE TABLE customer_private.request_message_file (
 id uuid PRIMARY KEY,
 request_id uuid NOT NULL REFERENCES customer_private.owned_request(id),
 principal_id uuid NOT NULL REFERENCES customer_private.principal(id),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 200 AND btrim(name)<>'' AND name !~ '[[:cntrl:]]'
  AND position('/' in name)=0 AND position(chr(92) in name)=0),
 mime text NOT NULL CHECK(mime IN ('application/pdf','image/png','image/jpeg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv','text/plain')),
 bytes integer NOT NULL CHECK(bytes BETWEEN 1 AND 4194304),
 sha256 text NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}$'),
 storage_ref text NOT NULL CHECK(storage_ref ~ '^(vercel-blob|s3):[a-zA-Z0-9._-]{1,200}$'),
 scan_status text NOT NULL DEFAULT 'BYPASSED' CHECK(scan_status='BYPASSED'),
 command_id uuid NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX request_message_file_request ON customer_private.request_message_file(request_id,created_at);
ALTER TABLE customer_private.request_message_file ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON customer_private.request_message_file FROM PUBLIC,corridra_runtime,corridra_auth;
CREATE TRIGGER request_message_file_immutable BEFORE UPDATE OR DELETE ON customer_private.request_message_file
 FOR EACH ROW EXECUTE FUNCTION app.reject_rewrite();

CREATE TABLE customer_private.request_message_attachment (
 message_id uuid NOT NULL REFERENCES customer_private.request_message(id),
 file_id uuid NOT NULL UNIQUE REFERENCES customer_private.request_message_file(id),
 ordinal smallint NOT NULL CHECK(ordinal BETWEEN 1 AND 5),
 PRIMARY KEY(message_id,ordinal)
);
ALTER TABLE customer_private.request_message_attachment ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON customer_private.request_message_attachment FROM PUBLIC,corridra_runtime,corridra_auth;
CREATE TRIGGER request_message_attachment_immutable BEFORE UPDATE OR DELETE ON customer_private.request_message_attachment
 FOR EACH ROW EXECUTE FUNCTION app.reject_rewrite();

-- The one denial. An unknown, foreign, revoked or missing request all end here, with the same code and words. Returns the
-- workspace the request was made in (for the event). The person is checked again after the row is read.
CREATE FUNCTION customer_private.request_message_owned(request uuid, actor uuid) RETURNS uuid
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE ws uuid;
BEGIN
 IF request IS NOT NULL THEN
  SELECT o.workspace_id INTO ws FROM customer_private.owned_request o WHERE o.id=request AND o.principal_id=actor
   AND NOT EXISTS(SELECT FROM customer_private.request_revocation v WHERE v.request_id=o.id);
 END IF;
 IF ws IS NULL THEN RAISE EXCEPTION 'Request is not available' USING ERRCODE='42501'; END IF;
 RETURN ws;
END $$;
REVOKE ALL ON FUNCTION customer_private.request_message_owned(uuid,uuid) FROM PUBLIC,corridra_runtime,corridra_auth;

-- Ids and a type only, in the same events and audit trail the other customer records use.
CREATE FUNCTION customer_private.request_message_record(tenant uuid, event_type text, request uuid, item uuid) RETURNS void
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE executor uuid;eid uuid:=gen_random_uuid();corr uuid:=gen_random_uuid();
BEGIN
 SELECT c.executor_id INTO executor FROM customer_private.configuration c JOIN identity.principal p ON p.id=c.executor_id
 WHERE c.synthetic AND p.kind='service' AND p.disabled_at IS NULL;
 IF executor IS NULL THEN RAISE EXCEPTION 'Customer authority unavailable' USING ERRCODE='42501'; END IF;
 INSERT INTO app.domain_event(id,tenant_id,type,schema_version,aggregate_type,aggregate_id,aggregate_version,actor_id,occurred_at,correlation_id,causation_id,payload)
 VALUES(eid,tenant,event_type,1,'customer_private_request_message',request::text,1,executor,clock_timestamp(),corr,corr,
  jsonb_build_object('request_id',request,'item_id',item));
 INSERT INTO app.audit_event(id,tenant_id,domain_event_id,actor_id,action) VALUES(gen_random_uuid(),tenant,eid,executor,event_type);
END $$;
REVOKE ALL ON FUNCTION customer_private.request_message_record(uuid,text,uuid,uuid) FROM PUBLIC,corridra_runtime,corridra_auth;

-- What the customer and the team may be told about one file: never the storage reference or the hash.
CREATE FUNCTION customer_private.request_message_file_shape(file uuid) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('id',f.id,'name',f.name,'mime',f.mime,'bytes',f.bytes,'scanStatus',f.scan_status,'at',f.created_at)
 FROM customer_private.request_message_file f WHERE f.id=file
$$;
REVOKE ALL ON FUNCTION customer_private.request_message_file_shape(uuid) FROM PUBLIC,corridra_runtime,corridra_auth;

-- One customer message or question with its files, in attachment order. author is the person's own side.
CREATE FUNCTION customer_private.request_message_shape(message uuid, who text) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('id',m.id,'kind',m.kind,'author',who,'body',m.body,'at',m.created_at,
  'files',coalesce((SELECT jsonb_agg(customer_private.request_message_file_shape(a.file_id) ORDER BY a.ordinal)
   FROM customer_private.request_message_attachment a WHERE a.message_id=m.id),'[]'::jsonb))
 FROM customer_private.request_message m WHERE m.id=message
$$;
REVOKE ALL ON FUNCTION customer_private.request_message_shape(uuid,text) FROM PUBLIC,corridra_runtime,corridra_auth;

-- The one writer of messages and questions. One command id per decision: a repeat answers with what was stored and writes
-- nothing; the same id for another request, person or kind is refused with the same words and code. Closed answers "closed".
CREATE FUNCTION customer_private.request_message_add(actor uuid, request uuid, command uuid, text_body text, file_ids uuid[], what text)
 RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE ws uuid;prior customer_private.request_message%ROWTYPE;note text:=btrim(text_body);files uuid[]:=coalesce(file_ids,ARRAY[]::uuid[]);
 total integer;usable integer;msg uuid;i integer;
BEGIN
 ws:=customer_private.request_message_owned(request,actor);
 PERFORM pg_advisory_xact_lock(hashtextextended('customer.request_message:'||request::text,0));
 IF command IS NULL THEN RAISE EXCEPTION 'Invalid message' USING ERRCODE='23514'; END IF;
 SELECT * INTO prior FROM customer_private.request_message WHERE command_id=command;
 IF FOUND THEN
  IF prior.request_id<>request OR prior.principal_id<>actor OR prior.kind<>what THEN RAISE EXCEPTION 'Command is not valid' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('changed',false,'replayed',true,'message',customer_private.request_message_shape(prior.id,'You'));
 END IF;
 IF NOT customer_private.request_message_open() THEN RETURN jsonb_build_object('changed',false,'reason','closed'); END IF;
 total:=cardinality(files);
 IF note IS NULL OR length(note) NOT BETWEEN 1 AND 4000 OR total>5 OR (what='question' AND total>0)
  OR array_position(files,NULL) IS NOT NULL
  OR (SELECT count(DISTINCT x) FROM unnest(files) x)<>total
 THEN RAISE EXCEPTION 'Invalid message' USING ERRCODE='23514'; END IF;
 -- Each file must be this person's, for this request, and not attached to another message already.
 SELECT count(*) INTO usable FROM customer_private.request_message_file f
 WHERE f.id=ANY(files) AND f.request_id=request AND f.principal_id=actor
 AND NOT EXISTS(SELECT FROM customer_private.request_message_attachment a WHERE a.file_id=f.id);
 IF usable<>total THEN RAISE EXCEPTION 'Invalid message' USING ERRCODE='23514'; END IF;
 BEGIN
  INSERT INTO customer_private.request_message(request_id,principal_id,kind,body,command_id)
  VALUES(request,actor,what,note,command) RETURNING id INTO msg;
 EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Command is not valid' USING ERRCODE='42501';
 END;
 FOR i IN 1..total LOOP
  INSERT INTO customer_private.request_message_attachment(message_id,file_id,ordinal) VALUES(msg,files[i],i);
 END LOOP;
 PERFORM customer_private.request_message_record(ws,CASE WHEN what='question' THEN 'customer.request.question_asked' ELSE 'customer.request.message_posted' END,request,msg);
 IF customer.actor_id() IS DISTINCT FROM actor THEN RAISE EXCEPTION 'Customer request access expired' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('changed',true,'replayed',false,'message',customer_private.request_message_shape(msg,'You'));
END $$;
REVOKE ALL ON FUNCTION customer_private.request_message_add(uuid,uuid,uuid,text,uuid[],text) FROM PUBLIC,corridra_runtime,corridra_auth;

-- Signed-in. Whether messaging is open, and whether the team reads a withdrawal reason (so the withdraw sheet may say so).
CREATE FUNCTION customer.request_message_state() RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=customer_private.request_actor();open_now boolean:=customer_private.request_message_open();
BEGIN
 IF customer.actor_id() IS DISTINCT FROM actor THEN RAISE EXCEPTION 'Customer request access expired' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('open',open_now,
  'reasonShared',open_now AND EXISTS(SELECT FROM customer_private.withdrawal_reason_share));
END $$;

-- Signed-in. The one thread of a request: the person's messages and questions and the team's replies (read in place from
-- app.mission_reply, never copied), oldest first, at most the newest 500. While the control is closed there is nothing to show.
CREATE FUNCTION customer.list_request_messages(request uuid) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=customer_private.request_actor();owned customer_private.owned_request%ROWTYPE;open_now boolean:=customer_private.request_message_open();items jsonb:='[]'::jsonb;
BEGIN
 PERFORM customer_private.request_message_owned(request,actor);
 IF open_now THEN
  SELECT * INTO owned FROM customer_private.owned_request WHERE id=request;
  SELECT coalesce(jsonb_agg(t.entry ORDER BY t.moment,t.entry_id),'[]'::jsonb) INTO items FROM (
   SELECT x.entry,x.moment,x.entry_id FROM (
    SELECT customer_private.request_message_shape(m.id,'You') AS entry,m.created_at AS moment,m.id AS entry_id
    FROM customer_private.request_message m WHERE m.request_id=request
    UNION ALL
    SELECT jsonb_build_object('id',p.id,'kind','reply','author','Corridra team','body',p.body,'at',p.created_at,'files','[]'::jsonb),p.created_at,p.id
    FROM app.mission_reply p
    WHERE p.tenant_id=owned.mission_tenant_id AND p.mission_id=owned.mission_id
    AND EXISTS(SELECT FROM app.mission_intake i WHERE i.id=owned.mission_id AND i.tenant_id=owned.mission_tenant_id AND i.retention_until>clock_timestamp())
   ) x ORDER BY x.moment DESC,x.entry_id DESC LIMIT 500
  ) t;
 END IF;
 IF customer.actor_id() IS DISTINCT FROM actor THEN RAISE EXCEPTION 'Customer request access expired' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('open',open_now,'items',items);
END $$;

CREATE FUNCTION customer.send_request_message(request uuid, command uuid, body text, file_ids uuid[]) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 RETURN customer_private.request_message_add(customer_private.request_actor(),request,command,body,file_ids,'message');
END $$;

CREATE FUNCTION customer.ask_request_question(request uuid, command uuid, body text) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 RETURN customer_private.request_message_add(customer_private.request_actor(),request,command,body,ARRAY[]::uuid[],'question');
END $$;

-- Signed-in. Step one of a file: checks the person may add a file to this request and whether this file command was
-- already recorded (a retry), so the server writes bytes only for a person who may. It writes nothing.
CREATE FUNCTION customer.reserve_request_file(request uuid, command uuid) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=customer_private.request_actor();prior customer_private.request_message_file%ROWTYPE;
BEGIN
 PERFORM customer_private.request_message_owned(request,actor);
 IF command IS NULL THEN RAISE EXCEPTION 'Invalid file' USING ERRCODE='23514'; END IF;
 SELECT * INTO prior FROM customer_private.request_message_file WHERE command_id=command;
 IF FOUND THEN
  IF prior.request_id<>request OR prior.principal_id<>actor THEN RAISE EXCEPTION 'Command is not valid' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('open',customer_private.request_message_open(),'file',customer_private.request_message_file_shape(prior.id));
 END IF;
 IF customer.actor_id() IS DISTINCT FROM actor THEN RAISE EXCEPTION 'Customer request access expired' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('open',customer_private.request_message_open(),'file',NULL);
END $$;

-- Signed-in. Step two: the bytes are in storage; record the file. At most 100 files per request, so an abandoned upload
-- cannot grow without bound. A repeat of the same command answers with the stored file and changes nothing.
CREATE FUNCTION customer.record_request_file(request uuid, command uuid, file uuid, file_name text, file_mime text, file_bytes integer,
 file_sha256 text, file_storage_ref text) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=customer_private.request_actor();ws uuid;prior customer_private.request_message_file%ROWTYPE;
BEGIN
 ws:=customer_private.request_message_owned(request,actor);
 PERFORM pg_advisory_xact_lock(hashtextextended('customer.request_message:'||request::text,0));
 IF command IS NULL OR file IS NULL THEN RAISE EXCEPTION 'Invalid file' USING ERRCODE='23514'; END IF;
 SELECT * INTO prior FROM customer_private.request_message_file WHERE command_id=command;
 IF FOUND THEN
  IF prior.request_id<>request OR prior.principal_id<>actor OR prior.id<>file THEN RAISE EXCEPTION 'Command is not valid' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('changed',false,'replayed',true,'file',customer_private.request_message_file_shape(prior.id));
 END IF;
 IF NOT customer_private.request_message_open() THEN RETURN jsonb_build_object('changed',false,'reason','closed'); END IF;
 IF (SELECT count(*) FROM customer_private.request_message_file f WHERE f.request_id=request)>=100
 THEN RAISE EXCEPTION 'Invalid file' USING ERRCODE='23514'; END IF;
 BEGIN
  INSERT INTO customer_private.request_message_file(id,request_id,principal_id,name,mime,bytes,sha256,storage_ref,command_id)
  VALUES(file,request,actor,btrim(file_name),file_mime,file_bytes,file_sha256,file_storage_ref,command);
 EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Command is not valid' USING ERRCODE='42501';
 END;
 PERFORM customer_private.request_message_record(ws,'customer.request.file_added',request,file);
 IF customer.actor_id() IS DISTINCT FROM actor THEN RAISE EXCEPTION 'Customer request access expired' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('changed',true,'replayed',false,'file',customer_private.request_message_file_shape(file));
END $$;

-- Signed-in. The stored reference of one attached file of the person's own request, for the download route, which reads the
-- bytes from private storage and checks the hash. Same denial as everywhere. Files never attached to a message stay hidden.
CREATE FUNCTION customer.request_message_file(request uuid, file uuid) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=customer_private.request_actor();f customer_private.request_message_file%ROWTYPE;
BEGIN
 PERFORM customer_private.request_message_owned(request,actor);
 SELECT x.* INTO f FROM customer_private.request_message_file x
 WHERE x.id=file AND x.request_id=request AND x.principal_id=actor
 AND EXISTS(SELECT FROM customer_private.request_message_attachment a WHERE a.file_id=x.id);
 IF NOT FOUND OR customer.actor_id() IS DISTINCT FROM actor THEN RAISE EXCEPTION 'Request is not available' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('id',f.id,'requestId',f.request_id,'name',f.name,'mime',f.mime,'bytes',f.bytes,'sha256',f.sha256,'storageRef',f.storage_ref);
END $$;

REVOKE ALL ON FUNCTION customer.request_message_state(),customer.list_request_messages(uuid),customer.send_request_message(uuid,uuid,text,uuid[]),
 customer.ask_request_question(uuid,uuid,text),customer.reserve_request_file(uuid,uuid),
 customer.record_request_file(uuid,uuid,uuid,text,text,integer,text,text),customer.request_message_file(uuid,uuid) FROM PUBLIC,corridra_auth;
GRANT EXECUTE ON FUNCTION customer.request_message_state(),customer.list_request_messages(uuid),customer.send_request_message(uuid,uuid,text,uuid[]),
 customer.ask_request_question(uuid,uuid,text),customer.reserve_request_file(uuid,uuid),
 customer.record_request_file(uuid,uuid,uuid,text,text,integer,text,text),customer.request_message_file(uuid,uuid) TO corridra_runtime;

-- Staff. The one session check of the two team reads below: an owner, admin or operator of the workspace named in the
-- session, with the same session, side and fresh-authenticator checks as app.mission_request_withdrawal. Returns the workspace.
CREATE FUNCTION app.request_message_staff() RETURNS uuid
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE staff uuid:=app.actor_id();t uuid:=NULLIF(current_setting('corridra.tenant_id',true),'')::uuid;
BEGIN
 IF staff IS NULL OR t IS NULL
  OR NOT coalesce(app.can_access(t,'INTERNAL',app.tenant_processing_purpose(t)),false)
  OR coalesce(app.member_role(t),'') NOT IN ('owner','admin','operator') OR NOT app.fresh_mfa()
  OR NOT EXISTS(SELECT FROM app.tenant w WHERE w.id=t AND (w.synthetic OR app.real_use_allowed(w.id)))
 THEN RAISE EXCEPTION 'Mission access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM identity.session s JOIN identity.assurance a ON a.session_id=s.id JOIN identity.principal p ON p.identity_id=s."userId"
 JOIN identity."user" u ON u.id=p.identity_id JOIN app.membership m ON m.user_id=p.id AND m.tenant_id=t
 WHERE p.id=staff AND p.disabled_at IS NULL AND u."twoFactorEnabled" AND m.revoked_at IS NULL AND m.role IN ('owner','admin','operator')
 AND p.operating_country=ANY(m.allowed_countries) AND current_setting('corridra.purpose',true)=ANY(m.allowed_purposes)
 AND encode(sha256(convert_to(s.token,'UTF8')),'hex')=current_setting('corridra.session_hash',true)
 AND s."expiresAt">clock_timestamp() AND s."createdAt">clock_timestamp()-interval '24 hours' AND a.verified_at>clock_timestamp()-interval '5 minutes'
 FOR SHARE OF s,a,p,u,m;
 IF NOT FOUND THEN RAISE EXCEPTION 'Mission access denied' USING ERRCODE='42501'; END IF;
 RETURN t;
END $$;
REVOKE ALL ON FUNCTION app.request_message_staff() FROM PUBLIC,corridra_runtime,corridra_auth;

-- Staff. The customer's messages and questions for one mission (author "Customer"), oldest first, with their files and the
-- scan state ('BYPASSED', shown as "not scanned"). The team answers with the existing reply path; nothing here writes.
CREATE FUNCTION app.mission_customer_messages(mission uuid) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t uuid;items jsonb;
BEGIN
 IF mission IS NULL THEN RAISE EXCEPTION 'Mission access denied' USING ERRCODE='42501'; END IF;
 t:=app.request_message_staff();
 SELECT coalesce(jsonb_agg(customer_private.request_message_shape(m.id,'Customer') ORDER BY m.created_at,m.id),'[]'::jsonb) INTO items
 FROM customer_private.request_message m
 JOIN customer_private.owned_request o ON o.id=m.request_id
 WHERE o.mission_tenant_id=t AND o.mission_id=mission
 AND (SELECT w.synthetic FROM app.tenant w WHERE w.id=o.workspace_id)=(SELECT w.synthetic FROM app.tenant w WHERE w.id=t)
 AND NOT EXISTS(SELECT FROM customer_private.request_revocation v WHERE v.request_id=o.id);
 RETURN jsonb_build_object('missionId',mission,'items',items);
END $$;

-- Staff. The stored reference of one attached file of a customer request in this workspace, for the download route.
CREATE FUNCTION app.mission_message_file(file uuid) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t uuid;f customer_private.request_message_file%ROWTYPE;
BEGIN
 IF file IS NULL THEN RAISE EXCEPTION 'Mission access denied' USING ERRCODE='42501'; END IF;
 t:=app.request_message_staff();
 SELECT x.* INTO f FROM customer_private.request_message_file x
 JOIN customer_private.owned_request o ON o.id=x.request_id
 WHERE x.id=file AND o.mission_tenant_id=t
 AND (SELECT w.synthetic FROM app.tenant w WHERE w.id=o.workspace_id)=(SELECT w.synthetic FROM app.tenant w WHERE w.id=t)
 AND NOT EXISTS(SELECT FROM customer_private.request_revocation v WHERE v.request_id=o.id)
 AND EXISTS(SELECT FROM customer_private.request_message_attachment a WHERE a.file_id=x.id);
 IF NOT FOUND THEN RAISE EXCEPTION 'Mission access denied' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('id',f.id,'requestId',f.request_id,'name',f.name,'mime',f.mime,'bytes',f.bytes,'sha256',f.sha256,
  'storageRef',f.storage_ref,'scanStatus',f.scan_status);
END $$;
REVOKE ALL ON FUNCTION app.mission_customer_messages(uuid),app.mission_message_file(uuid) FROM PUBLIC,corridra_auth;
GRANT EXECUTE ON FUNCTION app.mission_customer_messages(uuid),app.mission_message_file(uuid) TO corridra_runtime;
