-- ADR-095 section 1 (amends ADR-084 decision 5, "S6 detail"): the staff Delegations read of independent organiser
-- programmes. Owners and admins of the staff workspace read the public programmes of independent organisers as page
-- metadata and counts only. Read only: two new read functions, one new staff authority and two private helpers. No table,
-- policy, trigger or grant of an existing object is created, replaced or changed, and nothing here writes a row of any kind
-- (no audit row either, as the comparable application queue, ADR-078 and ADR-080).
-- What leaves the database: the words the organiser already made public on the latest page version (title and organiser
-- name), the page address, its state, version and times, the dates the organiser stated for that version, the archived
-- state where the lifecycle module is installed, and counts. Never: a person's name, label, statement, email or id, an
-- organiser's note, a price, fee, payment or economics value, terms text or an invitation recipient.
-- Counts: applications by their live status, only those made at or after the moment staff could read applications (the
-- ADR-080 moment, stored by publication 0002); registrations that are still current; and, where the terms module is
-- installed, the places held now and the place limit the organiser set. A module that is not installed leaves its field
-- out: it is never sent as zero.
-- The staff authority is its own function with its own name and words, copied in shape from staff_application_actor, so
-- the application, support, privacy and desk authorities stay independent of each other.
DO $guard$ BEGIN
 IF to_regprocedure('app.actor_id()') IS NULL
 OR to_regprocedure('app.fresh_mfa()') IS NULL
 OR to_regprocedure('app.can_access(uuid,text,text)') IS NULL
 OR to_regprocedure('app.member_role(uuid)') IS NULL
 OR to_regprocedure('customer_private.programme_application_summary(customer_private.programme_application)') IS NULL
 OR to_regprocedure('customer_private.programme_publication_latest(uuid)') IS NULL
 OR to_regprocedure('customer_private.programme_publication_state(customer_private.programme_publication)') IS NULL
 OR to_regprocedure('customer_private.programme_publication_iso(timestamptz)') IS NULL
 OR to_regclass('customer_private.programme_public_address') IS NULL
 OR to_regclass('customer_private.programme_publication') IS NULL
 OR to_regclass('customer_private.programme_publication_withdrawal') IS NULL
 OR to_regclass('customer_private.programme_publication_schedule') IS NULL
 OR to_regclass('customer_private.programme_application') IS NULL
 OR to_regclass('customer_private.programme_application_staff_reading') IS NULL
 OR to_regclass('customer_private.programme_registration') IS NULL
 OR to_regclass('customer_private.programme_participant_revocation') IS NULL
 OR to_regclass('app.tenant') IS NULL
 OR to_regclass('app.membership') IS NULL
 OR to_regclass('identity.principal') IS NULL
 OR to_regclass('identity.session') IS NULL
 OR to_regclass('identity.assurance') IS NULL
 OR to_regclass('identity."user"') IS NULL
 THEN RAISE EXCEPTION 'Staff programme desk prerequisites are missing'; END IF;
END $guard$;

-- Staff who may read the desk: an owner or admin of the staff workspace in the session, a fresh authenticator check and a
-- live session, in a sample workspace or in a real one while real use is open. The real-use module is optional, so its two
-- functions are used only where they exist: without them the processing purpose is the one in the session and only a
-- sample workspace is allowed.
CREATE FUNCTION customer_private.staff_programme_desk_actor() RETURNS uuid
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE staff uuid:=app.actor_id(); t uuid:=NULLIF(current_setting('corridra.tenant_id',true),'')::uuid;
 purpose text:=current_setting('corridra.purpose',true);real_ok boolean:=false;
BEGIN
 IF t IS NULL THEN RAISE EXCEPTION 'Programme desk access denied' USING ERRCODE='42501'; END IF;
 IF to_regprocedure('app.tenant_processing_purpose(uuid)') IS NOT NULL THEN EXECUTE 'SELECT app.tenant_processing_purpose($1)' INTO purpose USING t; END IF;
 IF to_regprocedure('app.real_use_allowed(uuid)') IS NOT NULL THEN EXECUTE 'SELECT coalesce(app.real_use_allowed($1),false)' INTO real_ok USING t; END IF;
 IF staff IS NULL OR purpose IS NULL OR NOT coalesce(app.can_access(t,'INTERNAL',purpose),false)
  OR coalesce(app.member_role(t),'') NOT IN ('owner','admin') OR NOT app.fresh_mfa()
  OR NOT EXISTS(SELECT FROM app.tenant WHERE id=t AND (synthetic OR real_ok)) THEN
  RAISE EXCEPTION 'Programme desk access denied' USING ERRCODE='42501';
 END IF;
 PERFORM 1 FROM identity.session s JOIN identity.assurance a ON a.session_id=s.id JOIN identity.principal p ON p.identity_id=s."userId"
 JOIN identity."user" u ON u.id=p.identity_id JOIN app.membership m ON m.user_id=p.id AND m.tenant_id=t
 WHERE p.id=staff AND p.disabled_at IS NULL AND u."twoFactorEnabled" AND m.revoked_at IS NULL AND m.role IN ('owner','admin')
 AND p.operating_country=ANY(m.allowed_countries) AND current_setting('corridra.purpose',true)=ANY(m.allowed_purposes)
 AND encode(sha256(convert_to(s.token,'UTF8')),'hex')=current_setting('corridra.session_hash',true)
 AND s."expiresAt">clock_timestamp() AND s."createdAt">clock_timestamp()-interval '24 hours' AND a.verified_at>clock_timestamp()-interval '5 minutes'
 FOR SHARE OF s,a,p,u,m;
 IF NOT FOUND THEN RAISE EXCEPTION 'Programme desk access denied' USING ERRCODE='42501'; END IF;
 RETURN staff;
END $$;

-- The programmes on the desk: every programme with at least one published page version, in workspaces of the kind the
-- staff workspace reads (sample or real), with the time its latest version was published. Private helper, granted to no one.
CREATE FUNCTION customer_private.staff_programme_desk_rows(sample boolean) RETURNS TABLE(programme_id uuid,published_at timestamptz)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT a.programme_id,max(p.created_at) FROM customer_private.programme_public_address a
 JOIN app.tenant w ON w.id=a.workspace_id
 JOIN customer_private.programme_publication p ON p.programme_id=a.programme_id
 WHERE w.synthetic=sample GROUP BY a.programme_id
$$;

-- One programme as the desk shows it. Private helper, granted to no one; the two reads call it after the authority.
-- The optional lifecycle and terms modules are read only where they are installed, through fixed statements.
CREATE FUNCTION customer_private.staff_programme_desk_item(programme uuid,since timestamptz) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE latest customer_private.programme_publication:=customer_private.programme_publication_latest(programme);
 slug text;dates customer_private.programme_publication_schedule;archived boolean;held integer;capacity integer;
 applications jsonb;registrations integer;
BEGIN
 SELECT a.slug INTO slug FROM customer_private.programme_public_address a WHERE a.programme_id=programme;
 SELECT * INTO dates FROM customer_private.programme_publication_schedule s WHERE s.publication_id=latest.id;
 IF to_regclass('customer_private.programme_current') IS NOT NULL THEN
  EXECUTE 'SELECT c.archived FROM customer_private.programme_current c WHERE c.id=$1' INTO archived USING programme;
 END IF;
 IF to_regprocedure('customer_private.terms_taken(uuid,uuid)') IS NOT NULL THEN
  EXECUTE 'SELECT customer_private.terms_taken($1,NULL)' INTO held USING programme;
 END IF;
 IF to_regprocedure('customer_private.terms_maximum(uuid)') IS NOT NULL THEN
  EXECUTE 'SELECT customer_private.terms_maximum($1)' INTO capacity USING programme;
 END IF;
 SELECT coalesce(jsonb_object_agg(x.status,x.n),'{}'::jsonb) INTO applications FROM (
  SELECT customer_private.programme_application_summary(a)->>'status' AS status,count(*)::integer AS n
  FROM customer_private.programme_application a WHERE a.programme_id=programme AND a.created_at>=since GROUP BY 1) x;
 SELECT count(*)::integer INTO registrations FROM customer_private.programme_registration r
 WHERE r.programme_id=programme AND NOT EXISTS(SELECT FROM customer_private.programme_participant_revocation v WHERE v.registration_id=r.id);
 RETURN jsonb_strip_nulls(jsonb_build_object(
  'programmeId',programme,'workspaceId',latest.workspace_id,'title',latest.copy->>'title','organiser',latest.copy->>'organiser',
  'address',slug,'pageState',customer_private.programme_publication_state(latest),'pageVersion',latest.version,
  'publishedAt',customer_private.programme_publication_iso(latest.created_at),'closesAt',customer_private.programme_publication_iso(latest.closes_at),
  'startsOn',to_char(dates.starts_on,'YYYY-MM-DD'),'endsOn',to_char(dates.ends_on,'YYYY-MM-DD'),'archived',archived,
  'counts',jsonb_build_object('applications',applications,'registrations',registrations,'places',held,'capacity',capacity)));
END $$;

-- The desk: one page of programmes, latest published first, at most 25. The total is the number of public programmes, a
-- count of public pages. Staff of a sample workspace see sample workspaces, staff of a real workspace see real ones.
CREATE FUNCTION customer.staff_programme_desk(after_id uuid DEFAULT NULL,page_size integer DEFAULT 25) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE staff_tenant uuid:=NULLIF(current_setting('corridra.tenant_id',true),'')::uuid;sample boolean;since timestamptz;
 cursor_at timestamptz;items jsonb;next_id uuid;total bigint;
BEGIN
 PERFORM customer_private.staff_programme_desk_actor();
 IF page_size IS NULL OR page_size NOT BETWEEN 1 AND 25 THEN RAISE EXCEPTION 'Invalid programme page size' USING ERRCODE='22023'; END IF;
 SELECT synthetic INTO sample FROM app.tenant WHERE id=staff_tenant;
 SELECT effective_from INTO since FROM customer_private.programme_application_staff_reading;
 IF after_id IS NOT NULL THEN
  SELECT d.published_at INTO cursor_at FROM customer_private.staff_programme_desk_rows(sample) d WHERE d.programme_id=after_id;
  IF cursor_at IS NULL THEN RAISE EXCEPTION 'Invalid programme cursor' USING ERRCODE='22023'; END IF;
 END IF;
 SELECT count(*) INTO total FROM customer_private.staff_programme_desk_rows(sample);
 SELECT coalesce(jsonb_agg(customer_private.staff_programme_desk_item(q.programme_id,since) ORDER BY q.published_at DESC,q.programme_id DESC),'[]'::jsonb)
 INTO items FROM (
  SELECT d.programme_id,d.published_at FROM customer_private.staff_programme_desk_rows(sample) d
  WHERE after_id IS NULL OR (d.published_at,d.programme_id)<(cursor_at,after_id)
  ORDER BY d.published_at DESC,d.programme_id DESC LIMIT page_size) q;
 IF jsonb_array_length(items)=page_size THEN
  next_id:=(items->(page_size-1)->>'programmeId')::uuid;
  SELECT d.published_at INTO cursor_at FROM customer_private.staff_programme_desk_rows(sample) d WHERE d.programme_id=next_id;
  IF NOT EXISTS(SELECT FROM customer_private.staff_programme_desk_rows(sample) d WHERE (d.published_at,d.programme_id)<(cursor_at,next_id)) THEN
   next_id:=NULL;
  END IF;
 END IF;
 RETURN jsonb_build_object('programmes',items,'total',total,'nextAfter',next_id);
END $$;

-- One programme of the desk with the history of its page versions (the latest 50). A programme with no published page, or
-- in a workspace of the other kind, is refused with the same words as any other refusal, so nothing tells them apart.
CREATE FUNCTION customer.staff_programme_desk_detail(programme uuid) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE staff_tenant uuid:=NULLIF(current_setting('corridra.tenant_id',true),'')::uuid;sample boolean;since timestamptz;history jsonb;
BEGIN
 PERFORM customer_private.staff_programme_desk_actor();
 SELECT synthetic INTO sample FROM app.tenant WHERE id=staff_tenant;
 IF programme IS NULL OR NOT EXISTS(SELECT FROM customer_private.staff_programme_desk_rows(sample) d WHERE d.programme_id=programme) THEN
  RAISE EXCEPTION 'Programme desk access denied' USING ERRCODE='42501';
 END IF;
 SELECT effective_from INTO since FROM customer_private.programme_application_staff_reading;
 SELECT coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('version',v.version,
   'publishedAt',customer_private.programme_publication_iso(v.created_at),'closesAt',customer_private.programme_publication_iso(v.closes_at),
   'withdrawnAt',customer_private.programme_publication_iso(v.withdrawn_at))) ORDER BY v.version DESC),'[]'::jsonb)
 INTO history FROM (
  SELECT p.version,p.created_at,p.closes_at,w.created_at AS withdrawn_at FROM customer_private.programme_publication p
  LEFT JOIN customer_private.programme_publication_withdrawal w ON w.publication_id=p.id
  WHERE p.programme_id=programme ORDER BY p.version DESC LIMIT 50) v;
 RETURN customer_private.staff_programme_desk_item(programme,since)||jsonb_build_object('history',history);
END $$;

REVOKE ALL ON FUNCTION customer_private.staff_programme_desk_actor(),customer_private.staff_programme_desk_rows(boolean),
 customer_private.staff_programme_desk_item(uuid,timestamptz),customer.staff_programme_desk(uuid,integer),
 customer.staff_programme_desk_detail(uuid) FROM PUBLIC,corridra_runtime,corridra_auth;
GRANT EXECUTE ON FUNCTION customer.staff_programme_desk(uuid,integer),customer.staff_programme_desk_detail(uuid) TO corridra_runtime;
