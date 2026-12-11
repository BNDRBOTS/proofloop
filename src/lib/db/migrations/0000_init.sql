-- ProofLoop: real PostgreSQL 17 schema. The database enforces the product promise.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id text PRIMARY KEY,
  github_id bigint NOT NULL UNIQUE,
  github_login text NOT NULL,
  display_name text NOT NULL,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_id_idx ON sessions(user_id);

CREATE TABLE projects (
  id text PRIMARY KEY,
  owner_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  github_owner text NOT NULL,
  github_name text NOT NULL,
  default_branch text NOT NULL DEFAULT 'main',
  base_url text,
  helper_name text,
  helper_key_set boolean NOT NULL DEFAULT false,
  contract_status text NOT NULL DEFAULT 'NONE' CHECK (contract_status IN ('NONE','PROPOSED','AGREED','EXISTING')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_user_id, github_owner, github_name)
);

CREATE TABLE encrypted_secrets (
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('GITHUB','HELPER')),
  encrypted_value text NOT NULL CHECK (length(encrypted_value) > 28),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, kind)
);

CREATE TABLE verification_contracts (
  id text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version integer NOT NULL,
  summary text NOT NULL,
  steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  commands jsonb NOT NULL DEFAULT '[]'::jsonb,
  contract_hash text NOT NULL,
  status text NOT NULL CHECK (status IN ('PROPOSED','AGREED','EXISTING','RETIRED')),
  proposed_at timestamptz NOT NULL DEFAULT now(),
  agreed_at timestamptz,
  agreed_by text REFERENCES users(id),
  UNIQUE (project_id, version)
);
CREATE UNIQUE INDEX one_active_contract_per_project ON verification_contracts(project_id) WHERE status IN ('AGREED','EXISTING');

CREATE TABLE changes (
  id text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  requested_by text NOT NULL REFERENCES users(id),
  request_text text NOT NULL CHECK (length(btrim(request_text)) > 0),
  status text NOT NULL DEFAULT 'PREPARING' CHECK (status IN ('PREPARING','NEEDS_HELP','NEEDS_CONTRACT','WORKING','CHECKING','NEEDS_DECISION','SHIPPED','STOPPED','UNDONE','FAILED','UNPROVABLE')),
  base_sha text NOT NULL,
  final_sha text,
  risk_level text CHECK (risk_level IN ('ROUTINE','HIGH_RISK','UNKNOWN')),
  risk_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0 AND attempts <= 3),
  contract_id text REFERENCES verification_contracts(id),
  decision_kind text CHECK (decision_kind IN ('SHIP_OR_STOP','RETRY_OR_STOP')),
  why_key text,
  why_text text,
  stop_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX changes_project_id_idx ON changes(project_id, created_at DESC);
CREATE INDEX changes_status_idx ON changes(status);

CREATE TABLE code_versions (
  change_id text NOT NULL REFERENCES changes(id) ON DELETE CASCADE,
  sha text NOT NULL,
  diff_text text NOT NULL,
  changed_files jsonb NOT NULL,
  owned_tables text[] NOT NULL DEFAULT '{}',
  changed_lines integer NOT NULL DEFAULT 0 CHECK (changed_lines >= 0),
  deleted_files text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (change_id, sha)
);

CREATE TABLE verification_runs (
  id text PRIMARY KEY,
  change_id text NOT NULL REFERENCES changes(id) ON DELETE CASCADE,
  sha text NOT NULL,
  purpose text NOT NULL DEFAULT 'CHANGE' CHECK (purpose IN ('CHANGE','AFTER_SHIPPING','UNDO')),
  contract_id text REFERENCES verification_contracts(id),
  contract_hash text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PASSED','FAILED')),
  exit_code integer,
  command_output text,
  console_notes jsonb NOT NULL DEFAULT '[]'::jsonb,
  pages_opened jsonb NOT NULL DEFAULT '[]'::jsonb,
  network_activity jsonb NOT NULL DEFAULT '[]'::jsonb,
  manifest_hash text,
  voided_at timestamptz,
  failure_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  FOREIGN KEY (change_id, sha) REFERENCES code_versions(change_id, sha)
);
CREATE INDEX verification_runs_change_sha_idx ON verification_runs(change_id, sha, status);

CREATE TABLE evidence_artifacts (
  id text PRIMARY KEY,
  run_id text NOT NULL REFERENCES verification_runs(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('SCREENSHOT','NOTE','LOG','NETWORK','MANIFEST')),
  name text NOT NULL,
  mime_type text NOT NULL,
  content bytea NOT NULL CHECK (octet_length(content) > 0),
  sha256 text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX evidence_artifacts_run_id_idx ON evidence_artifacts(run_id, name);

CREATE TABLE decisions (
  id text PRIMARY KEY,
  change_id text NOT NULL REFERENCES changes(id) ON DELETE CASCADE,
  sha text NOT NULL,
  decided_by text NOT NULL REFERENCES users(id),
  choice text NOT NULL CHECK (choice IN ('SHIP','STOP','RETRY')),
  reason_key text NOT NULL,
  why_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (change_id, sha) REFERENCES code_versions(change_id, sha),
  UNIQUE (change_id, sha)
);

CREATE TABLE shipments (
  id text PRIMARY KEY,
  change_id text NOT NULL UNIQUE REFERENCES changes(id) ON DELETE CASCADE,
  sha text NOT NULL,
  verification_run_id text NOT NULL REFERENCES verification_runs(id),
  decision_id text REFERENCES decisions(id),
  shipped_at timestamptz NOT NULL DEFAULT now(),
  post_ship_run_id text REFERENCES verification_runs(id),
  undone_at timestamptz,
  FOREIGN KEY (change_id, sha) REFERENCES code_versions(change_id, sha)
);

CREATE TABLE undos (
  change_id text PRIMARY KEY REFERENCES changes(id) ON DELETE CASCADE,
  shipment_id text NOT NULL REFERENCES shipments(id),
  revert_sha text NOT NULL,
  verification_run_id text NOT NULL REFERENCES verification_runs(id),
  undone_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (change_id, revert_sha) REFERENCES code_versions(change_id, sha)
);

CREATE TABLE jobs (
  id text PRIMARY KEY,
  dedupe_key text NOT NULL UNIQUE,
  type text NOT NULL CHECK (type IN ('PREPARE_PROJECT','DRAFT_CONTRACT','MAKE_CHANGE','RUN_VERIFICATION','AUTO_SHIP','POST_SHIP_VERIFICATION','UNDO','NOTIFY')),
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'READY' CHECK (status IN ('READY','RUNNING','DONE','FAILED')),
  available_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0,
  locked_at timestamptz,
  locked_by text,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX jobs_ready_idx ON jobs(status, available_at, created_at);

CREATE TABLE notifications (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  change_id text REFERENCES changes(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  body text NOT NULL CHECK (length(btrim(body)) > 0),
  kind text NOT NULL CHECK (kind IN ('SHIPPED','NEEDS_DECISION','CHECKS_PROPOSED','AFTER_SHIPPING_FAILED','AFTER_SHIPPING_PASSED','UNDONE','STOPPED','COULD_NOT_FINISH')),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notifications_plain_english CHECK (
    title !~* '\m(repo|branch|commit|PR|CI|Docker|Playwright|regression|endpoint|deploy[[:space:]]log|stack[[:space:]]trace|merge[[:space:]]conflict|token|cache|sync|render|query)\M'
    AND body !~* '\m(repo|branch|commit|PR|CI|Docker|Playwright|regression|endpoint|deploy[[:space:]]log|stack[[:space:]]trace|merge[[:space:]]conflict|token|cache|sync|render|query)\M'
  )
);
CREATE INDEX notifications_user_id_idx ON notifications(user_id, read_at, created_at DESC);

CREATE OR REPLACE FUNCTION proofloop_set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE TRIGGER projects_set_updated_at BEFORE UPDATE ON projects FOR EACH ROW EXECUTE FUNCTION proofloop_set_updated_at();
CREATE TRIGGER changes_set_updated_at BEFORE UPDATE ON changes FOR EACH ROW EXECUTE FUNCTION proofloop_set_updated_at();
CREATE TRIGGER encrypted_secrets_set_updated_at BEFORE UPDATE ON encrypted_secrets FOR EACH ROW EXECUTE FUNCTION proofloop_set_updated_at();

-- A new saved version voids every earlier check of that change (I4).
CREATE OR REPLACE FUNCTION proofloop_void_old_runs() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.final_sha IS DISTINCT FROM OLD.final_sha AND NEW.final_sha IS NOT NULL THEN
    UPDATE verification_runs
       SET voided_at = now()
     WHERE change_id = NEW.id
       AND sha <> NEW.final_sha
       AND voided_at IS NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER changes_void_old_runs BEFORE UPDATE OF final_sha ON changes FOR EACH ROW EXECUTE FUNCTION proofloop_void_old_runs();

CREATE OR REPLACE FUNCTION proofloop_record_code_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE changes SET final_sha = NEW.sha, updated_at = now() WHERE id = NEW.change_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'proofloop: no change for saved version';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER code_versions_record_final BEFORE INSERT ON code_versions FOR EACH ROW EXECUTE FUNCTION proofloop_record_code_version();

CREATE OR REPLACE FUNCTION proofloop_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'proofloop: this record cannot be changed or removed';
END $$;
CREATE TRIGGER code_versions_immutable BEFORE UPDATE OR DELETE ON code_versions FOR EACH ROW EXECUTE FUNCTION proofloop_immutable();
CREATE TRIGGER evidence_artifacts_immutable BEFORE UPDATE OR DELETE ON evidence_artifacts FOR EACH ROW EXECUTE FUNCTION proofloop_immutable();
CREATE TRIGGER decisions_immutable BEFORE UPDATE OR DELETE ON decisions FOR EACH ROW EXECUTE FUNCTION proofloop_immutable();
CREATE TRIGGER undos_immutable BEFORE UPDATE OR DELETE ON undos FOR EACH ROW EXECUTE FUNCTION proofloop_immutable();
CREATE TRIGGER verification_runs_no_delete BEFORE DELETE ON verification_runs FOR EACH ROW EXECUTE FUNCTION proofloop_immutable();
CREATE TRIGGER shipments_no_delete BEFORE DELETE ON shipments FOR EACH ROW EXECUTE FUNCTION proofloop_immutable();

CREATE OR REPLACE FUNCTION proofloop_artifact_hash() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.sha256 := encode(digest(NEW.content, 'sha256'), 'hex');
  RETURN NEW;
END $$;
CREATE TRIGGER evidence_artifacts_hash BEFORE INSERT ON evidence_artifacts FOR EACH ROW EXECUTE FUNCTION proofloop_artifact_hash();

-- Canonical manifest over every non-manifest artifact, ordered by name.
CREATE OR REPLACE FUNCTION proofloop_expected_manifest(p_run_id text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce(string_agg(kind || '  ' || name || '  ' || sha256, E'\n' ORDER BY name, kind, sha256), '')
    FROM evidence_artifacts
   WHERE evidence_artifacts.run_id = p_run_id
     AND kind <> 'MANIFEST';
$$;

CREATE OR REPLACE FUNCTION proofloop_check_passed_run() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  expected text;
  expected_hash text;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status = 'PASSED' THEN
    IF (to_jsonb(NEW) - 'voided_at') IS DISTINCT FROM (to_jsonb(OLD) - 'voided_at') THEN
      RAISE EXCEPTION 'proofloop: a passed check is immutable except for being voided';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.status = 'PASSED' THEN
    IF NEW.exit_code IS DISTINCT FROM 0 OR NEW.manifest_hash IS NULL OR NEW.command_output IS NULL
       OR NEW.completed_at IS NULL OR NEW.voided_at IS NOT NULL THEN
      RAISE EXCEPTION 'proofloop: a passed check needs a clean finish, exact output, and a sealed manifest';
    END IF;
    IF jsonb_array_length(NEW.console_notes) = 0 OR jsonb_array_length(NEW.pages_opened) = 0
       OR jsonb_array_length(NEW.network_activity) = 0 THEN
      RAISE EXCEPTION 'proofloop: a passed check needs real notes, pages, and network activity';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM evidence_artifacts WHERE run_id = NEW.id AND kind = 'SCREENSHOT')
       OR NOT EXISTS (SELECT 1 FROM evidence_artifacts WHERE run_id = NEW.id AND kind = 'NOTE')
       OR NOT EXISTS (SELECT 1 FROM evidence_artifacts WHERE run_id = NEW.id AND kind = 'LOG')
       OR NOT EXISTS (SELECT 1 FROM evidence_artifacts WHERE run_id = NEW.id AND kind = 'NETWORK') THEN
      RAISE EXCEPTION 'proofloop: a passed check needs a picture, a note, a log, and a network record';
    END IF;
    expected := proofloop_expected_manifest(NEW.id);
    expected_hash := encode(digest(convert_to(expected, 'UTF8'), 'sha256'), 'hex');
    IF NEW.manifest_hash IS DISTINCT FROM expected_hash THEN
      RAISE EXCEPTION 'proofloop: the sealed manifest does not match the saved evidence';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM evidence_artifacts
       WHERE run_id = NEW.id AND kind = 'MANIFEST'
         AND sha256 = expected_hash
         AND content = convert_to(expected, 'UTF8')
    ) THEN
      RAISE EXCEPTION 'proofloop: the sealed manifest is missing';
    END IF;
  ELSIF NEW.status = 'FAILED' THEN
    IF NEW.exit_code IS NULL OR NEW.failure_reason IS NULL OR NEW.completed_at IS NULL THEN
      RAISE EXCEPTION 'proofloop: a failed check needs its finish code, reason, and time';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER verification_runs_check_passed BEFORE INSERT OR UPDATE ON verification_runs FOR EACH ROW EXECUTE FUNCTION proofloop_check_passed_run();

-- A routine passing check is sufficient; the database ships it with no person in the loop.
CREATE OR REPLACE FUNCTION proofloop_enqueue_routine_ship() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  c changes%ROWTYPE;
BEGIN
  IF NEW.status = 'PASSED' AND OLD.status <> 'PASSED'
     AND NEW.purpose = 'CHANGE' AND NEW.voided_at IS NULL THEN
    SELECT * INTO c FROM changes WHERE id = NEW.change_id FOR UPDATE;
    IF c.risk_level = 'ROUTINE' AND c.final_sha = NEW.sha
       AND c.status NOT IN ('STOPPED','UNDONE','SHIPPED')
       AND NOT EXISTS (SELECT 1 FROM shipments WHERE change_id = NEW.change_id) THEN
      INSERT INTO jobs (id, dedupe_key, type, payload)
      VALUES ('job_' || encode(gen_random_bytes(16), 'hex'), 'auto-ship:' || NEW.change_id || ':' || NEW.sha,
              'AUTO_SHIP', jsonb_build_object('changeId', NEW.change_id, 'sha', NEW.sha, 'runId', NEW.id))
      ON CONFLICT (dedupe_key) DO NOTHING;
    ELSIF c.risk_level = 'HIGH_RISK' THEN
      INSERT INTO jobs (id, dedupe_key, type, payload)
      VALUES ('job_' || encode(gen_random_bytes(16), 'hex'), 'notify-decision:' || NEW.change_id || ':' || NEW.sha,
              'NOTIFY', jsonb_build_object('noticeKind', 'NEEDS_DECISION', 'changeId', NEW.change_id))
      ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER verification_runs_enqueue_ship AFTER UPDATE OF status ON verification_runs FOR EACH ROW EXECUTE FUNCTION proofloop_enqueue_routine_ship();

-- The shipping gate: exact final version, real passing check, agreed checks, and a decision only when delicate.
CREATE OR REPLACE FUNCTION proofloop_enforce_shipment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  c changes%ROWTYPE;
  p projects%ROWTYPE;
  r verification_runs%ROWTYPE;
  d decisions%ROWTYPE;
  vc verification_contracts%ROWTYPE;
BEGIN
  SELECT * INTO c FROM changes WHERE id = NEW.change_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'proofloop: unknown change'; END IF;
  IF c.final_sha IS DISTINCT FROM NEW.sha THEN RAISE EXCEPTION 'proofloop: a different saved version is now final'; END IF;
  IF c.status IN ('STOPPED','UNDONE','SHIPPED') THEN RAISE EXCEPTION 'proofloop: this change is closed'; END IF;
  SELECT * INTO p FROM projects WHERE id = c.project_id FOR UPDATE;

  SELECT * INTO r FROM verification_runs WHERE id = NEW.verification_run_id FOR UPDATE;
  IF NOT FOUND OR r.change_id <> NEW.change_id OR r.sha <> NEW.sha OR r.purpose <> 'CHANGE'
     OR r.status <> 'PASSED' OR r.exit_code <> 0 OR r.voided_at IS NOT NULL THEN
    RAISE EXCEPTION 'proofloop: shipping needs a passing check of the exact final version';
  END IF;

  SELECT * INTO vc FROM verification_contracts
   WHERE project_id = c.project_id AND status IN ('AGREED','EXISTING')
   ORDER BY version DESC LIMIT 1;
  IF NOT FOUND OR vc.contract_hash <> r.contract_hash OR vc.id <> r.contract_id THEN
    RAISE EXCEPTION 'proofloop: the check must use the agreed set of checks';
  END IF;

  IF c.risk_level = 'ROUTINE' THEN
    IF NEW.decision_id IS NOT NULL THEN
      RAISE EXCEPTION 'proofloop: an ordinary passing change must never wait for a person';
    END IF;
  ELSIF c.risk_level = 'HIGH_RISK' THEN
    IF NEW.decision_id IS NULL THEN RAISE EXCEPTION 'proofloop: a delicate change needs one click from its owner'; END IF;
    SELECT * INTO d FROM decisions WHERE id = NEW.decision_id;
    IF NOT FOUND OR d.change_id <> NEW.change_id OR d.sha <> NEW.sha OR d.choice <> 'SHIP'
       OR d.decided_by <> p.owner_user_id THEN
      RAISE EXCEPTION 'proofloop: the one-click decision does not match this exact version';
    END IF;
  ELSE
    RAISE EXCEPTION 'proofloop: risk has not been decided by the rules';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER shipments_enforce_gate BEFORE INSERT ON shipments FOR EACH ROW EXECUTE FUNCTION proofloop_enforce_shipment();

CREATE OR REPLACE FUNCTION proofloop_after_shipment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE changes SET status = 'SHIPPED', updated_at = now() WHERE id = NEW.change_id;
  INSERT INTO jobs (id, dedupe_key, type, payload)
  VALUES ('job_' || encode(gen_random_bytes(16), 'hex'), 'post-ship:' || NEW.change_id || ':' || NEW.sha,
          'POST_SHIP_VERIFICATION', jsonb_build_object('changeId', NEW.change_id, 'sha', NEW.sha))
  ON CONFLICT (dedupe_key) DO NOTHING;
  INSERT INTO jobs (id, dedupe_key, type, payload)
  VALUES ('job_' || encode(gen_random_bytes(16), 'hex'), 'notify-shipped:' || NEW.change_id,
          'NOTIFY', jsonb_build_object('noticeKind', 'SHIPPED', 'changeId', NEW.change_id))
  ON CONFLICT (dedupe_key) DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER shipments_after_insert AFTER INSERT ON shipments FOR EACH ROW EXECUTE FUNCTION proofloop_after_shipment();

CREATE OR REPLACE FUNCTION proofloop_protect_shipment_update() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r verification_runs%ROWTYPE;
BEGIN
  IF NEW.change_id <> OLD.change_id OR NEW.sha <> OLD.sha
     OR NEW.verification_run_id <> OLD.verification_run_id
     OR NEW.decision_id IS DISTINCT FROM OLD.decision_id
     OR NEW.shipped_at <> OLD.shipped_at THEN
    RAISE EXCEPTION 'proofloop: a shipment cannot be rewritten';
  END IF;
  IF NEW.post_ship_run_id IS DISTINCT FROM OLD.post_ship_run_id AND NEW.post_ship_run_id IS NOT NULL THEN
    SELECT * INTO r FROM verification_runs WHERE id = NEW.post_ship_run_id;
    IF NOT FOUND OR r.change_id <> OLD.change_id OR r.sha <> OLD.sha OR r.purpose <> 'AFTER_SHIPPING' THEN
      RAISE EXCEPTION 'proofloop: the after-shipping check does not match this shipment';
    END IF;
  END IF;
  IF NEW.undone_at IS DISTINCT FROM OLD.undone_at AND NEW.undone_at IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM undos WHERE change_id = OLD.change_id) THEN
      RAISE EXCEPTION 'proofloop: an undo needs its own passing check';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER shipments_protect_update BEFORE UPDATE ON shipments FOR EACH ROW EXECUTE FUNCTION proofloop_protect_shipment_update();

-- One-click undo is recorded only after the reverted version passes its own check.
CREATE OR REPLACE FUNCTION proofloop_enforce_undo() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s shipments%ROWTYPE; c changes%ROWTYPE; r verification_runs%ROWTYPE; vc verification_contracts%ROWTYPE;
BEGIN
  SELECT * INTO s FROM shipments WHERE id = NEW.shipment_id FOR UPDATE;
  IF NOT FOUND OR s.change_id <> NEW.change_id OR s.undone_at IS NOT NULL THEN
    RAISE EXCEPTION 'proofloop: this change has not been shipped or is already undone';
  END IF;
  SELECT * INTO c FROM changes WHERE id = NEW.change_id FOR UPDATE;
  IF c.status <> 'SHIPPED' THEN RAISE EXCEPTION 'proofloop: only a shipped change can be undone'; END IF;
  IF NOT EXISTS (SELECT 1 FROM code_versions WHERE change_id = NEW.change_id AND sha = NEW.revert_sha) THEN
    RAISE EXCEPTION 'proofloop: the reverted version has not been saved';
  END IF;
  SELECT * INTO r FROM verification_runs WHERE id = NEW.verification_run_id;
  IF NOT FOUND OR r.change_id <> NEW.change_id OR r.sha <> NEW.revert_sha OR r.purpose <> 'UNDO'
     OR r.status <> 'PASSED' OR r.exit_code <> 0 OR r.voided_at IS NOT NULL THEN
    RAISE EXCEPTION 'proofloop: an undo needs a passing check of the reverted version';
  END IF;
  SELECT * INTO vc FROM verification_contracts WHERE project_id = c.project_id AND status IN ('AGREED','EXISTING') ORDER BY version DESC LIMIT 1;
  IF NOT FOUND OR vc.contract_hash <> r.contract_hash OR vc.id <> r.contract_id THEN
    RAISE EXCEPTION 'proofloop: the undo check must use the agreed set of checks';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER undos_enforce_gate BEFORE INSERT ON undos FOR EACH ROW EXECUTE FUNCTION proofloop_enforce_undo();

CREATE OR REPLACE FUNCTION proofloop_after_undo() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE shipments SET undone_at = now() WHERE id = NEW.shipment_id;
  UPDATE changes SET status = 'UNDONE', updated_at = now() WHERE id = NEW.change_id;
  INSERT INTO jobs (id, dedupe_key, type, payload)
  VALUES ('job_' || encode(gen_random_bytes(16), 'hex'), 'notify-undone:' || NEW.change_id,
          'NOTIFY', jsonb_build_object('noticeKind', 'UNDONE', 'changeId', NEW.change_id))
  ON CONFLICT (dedupe_key) DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER undos_after_insert AFTER INSERT ON undos FOR EACH ROW EXECUTE FUNCTION proofloop_after_undo();

-- Nobody may simply declare a change shipped or undone.
CREATE OR REPLACE FUNCTION proofloop_protect_change_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'SHIPPED' AND NOT EXISTS (SELECT 1 FROM shipments WHERE change_id = NEW.id) THEN
    RAISE EXCEPTION 'proofloop: shipping is recorded by the shipping gate only';
  END IF;
  IF NEW.status = 'UNDONE' AND NOT EXISTS (SELECT 1 FROM undos WHERE change_id = NEW.id) THEN
    RAISE EXCEPTION 'proofloop: undoing is recorded by the undo gate only';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER changes_protect_status BEFORE UPDATE OF status ON changes FOR EACH ROW EXECUTE FUNCTION proofloop_protect_change_status();

-- Postgres-native queue: exactly one worker claims each ready job.
CREATE OR REPLACE FUNCTION proofloop_claim_job(worker_id text) RETURNS SETOF jobs LANGUAGE plpgsql AS $$
DECLARE claimed jobs%ROWTYPE;
BEGIN
  UPDATE jobs
     SET status = 'RUNNING', locked_at = now(), locked_by = worker_id, attempts = attempts + 1
   WHERE id = (
     SELECT id FROM jobs
      WHERE status = 'READY' AND available_at <= now()
      ORDER BY created_at, id
      FOR UPDATE SKIP LOCKED
      LIMIT 1
   )
   RETURNING * INTO claimed;
  IF FOUND THEN RETURN NEXT claimed; END IF;
END $$;

CREATE OR REPLACE FUNCTION proofloop_complete_job(job_id text, worker_id text, failure text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  UPDATE jobs
     SET status = CASE WHEN failure IS NULL THEN 'DONE' ELSE 'FAILED' END,
         last_error = failure,
         completed_at = now(),
         available_at = CASE WHEN failure IS NULL THEN now() ELSE now() + interval '30 seconds' END,
         locked_at = NULL,
         locked_by = NULL
   WHERE id = job_id AND locked_by = worker_id AND status = 'RUNNING';
END $$;
