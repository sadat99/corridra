-- ADR-098: the Corridra team can read the reason a customer gave when withdrawing a request, but only under a disclosed
-- cut-over. Additive only: one new read-only function. Nothing existing is changed or replaced: the request withdrawal
-- module is untouched, and app.mission_request_withdrawal (which never returns the reason) stays as it is.
-- Privacy: a withdrawal made before the cut-over was made under the promise that the reason stays with the customer, so
-- its reason is never returned. A reason is returned only when ALL of these hold: the withdrawal was recorded at or after
-- the cut-over row written by file 0001, the request message control was open at the moment the withdrawal was recorded
-- (so the customer saw the disclosure line), and the control is open now. Otherwise reason is null and shared is false,
-- which is the same information as app.mission_request_withdrawal.
-- Who may read it: the same people, session, side and fresh-authenticator checks as app.mission_request_withdrawal.
-- The reason is never written to events, logs or errors, and this function writes nothing.
DO $guard$ BEGIN
 IF to_regclass('customer_private.request_message_control') IS NULL
 OR to_regclass('customer_private.withdrawal_reason_share') IS NULL
 OR to_regprocedure('customer_private.request_message_open()') IS NULL
 OR to_regclass('customer_private.request_withdrawal_event') IS NULL
 OR to_regclass('customer_private.owned_request') IS NULL
 OR to_regclass('customer_private.request_revocation') IS NULL
 OR to_regprocedure('app.actor_id()') IS NULL
 OR to_regprocedure('app.member_role(uuid)') IS NULL
 OR to_regprocedure('app.fresh_mfa()') IS NULL
 OR to_regprocedure('app.can_access(uuid,text,text)') IS NULL
 OR to_regprocedure('app.tenant_processing_purpose(uuid)') IS NULL
 OR to_regprocedure('app.real_use_allowed(uuid)') IS NULL
 OR to_regprocedure('app.mission_request_withdrawal(uuid)') IS NULL
 THEN RAISE EXCEPTION 'Staff withdrawal reason prerequisites are missing'; END IF;
END $guard$;

CREATE FUNCTION app.mission_request_withdrawal_detail(mission uuid) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE staff uuid:=app.actor_id();t uuid:=NULLIF(current_setting('corridra.tenant_id',true),'')::uuid;
 hit timestamptz;why text;cut timestamptz;open_now boolean:=false;open_then boolean:=false;shown boolean:=false;
BEGIN
 IF staff IS NULL OR t IS NULL OR mission IS NULL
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
 -- The newest event of each request decides, by its sequence number (never by a clock).
 SELECT l.occurred_at,l.reason INTO hit,why
 FROM (SELECT DISTINCT ON (e.request_id) e.state,e.occurred_at,e.reason
   FROM customer_private.request_withdrawal_event e
   JOIN customer_private.owned_request o ON o.id=e.request_id
   WHERE o.mission_tenant_id=t AND o.mission_id=mission
   AND (SELECT w.synthetic FROM app.tenant w WHERE w.id=o.workspace_id)=(SELECT w.synthetic FROM app.tenant w WHERE w.id=t)
   AND NOT EXISTS(SELECT FROM customer_private.request_revocation v WHERE v.request_id=e.request_id)
   ORDER BY e.request_id,e.seq DESC) l
 WHERE l.state='withdrawn'
 ORDER BY l.occurred_at DESC LIMIT 1;
 open_now:=customer_private.request_message_open();
 IF hit IS NOT NULL AND open_now THEN
  SELECT coalesce((SELECT c.enabled FROM customer_private.request_message_control c WHERE c.created_at<=hit ORDER BY c.version DESC LIMIT 1),false) INTO open_then;
 END IF;
 SELECT s.effective_from INTO cut FROM customer_private.withdrawal_reason_share s;
 shown:=hit IS NOT NULL AND open_now AND open_then AND cut IS NOT NULL AND hit>=cut;
 RETURN jsonb_build_object('missionId',mission,'withdrawn',hit IS NOT NULL,'at',hit,
  'shared',shown,'reason',CASE WHEN shown THEN why ELSE NULL END);
END $$;
REVOKE ALL ON FUNCTION app.mission_request_withdrawal_detail(uuid) FROM PUBLIC,corridra_auth;
GRANT EXECUTE ON FUNCTION app.mission_request_withdrawal_detail(uuid) TO corridra_runtime;
