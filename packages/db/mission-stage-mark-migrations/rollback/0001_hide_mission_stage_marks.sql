-- ADR-097 rollback. Hides the stage marks module: drops the marker app.mission_stage_marks_installed(), so the staff service
-- answers not installed and refuses a mark, drops the customer read customer.request_stage_marks(uuid), so the request detail
-- route answers exactly as before (its presence check fails), and revokes INSERT on app.mission_stage_mark from
-- corridra_runtime, so no mark can be added. The table, its rows, their events and the module's registry row stay: marks are
-- append-only and harmless when unread, and reinstalling needs a new reviewed forward file. The first rollback step is not
-- merging or mounting the Room and staff screens, or turning CORRIDRA_UX_ACCOUNT_V18 off once they exist; run this file only
-- through a further reviewed forward run.
-- One statement (one DO block) with no BEGIN or COMMIT of its own, so it is all or nothing however it is run. It first takes
-- the migration lock the installer takes, and refuses, changing nothing, unless the marker and the module's registry row
-- both exist.
DO $rollback$ BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('corridra:migrations'));
 IF to_regprocedure('app.mission_stage_marks_installed()') IS NULL OR to_regclass('mission_stage_mark_migrations.applied') IS NULL THEN
  RAISE EXCEPTION 'Stage marks rollback refused: the module is not installed';
 END IF;
 IF NOT EXISTS(SELECT FROM mission_stage_mark_migrations.applied WHERE name='0001_mission_stage_marks.sql') THEN
  RAISE EXCEPTION 'Stage marks rollback refused: the module is not recorded as installed';
 END IF;
 EXECUTE 'DROP FUNCTION app.mission_stage_marks_installed()';
 EXECUTE 'DROP FUNCTION customer.request_stage_marks(uuid)';
 EXECUTE 'REVOKE INSERT ON app.mission_stage_mark FROM corridra_runtime';
END $rollback$;
