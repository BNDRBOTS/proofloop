-- A saved version can be checked even when it is not the change's current final version
-- (for example, the live version after shipping or the reverted version after undo).
CREATE TABLE verified_versions (
  change_id text NOT NULL REFERENCES changes(id) ON DELETE CASCADE,
  sha text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (change_id, sha)
);
INSERT INTO verified_versions (change_id, sha)
SELECT change_id, sha FROM code_versions ON CONFLICT DO NOTHING;

ALTER TABLE shipments ADD COLUMN merge_sha text;

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT conrelid::regclass AS tbl, conname
      FROM pg_constraint
     WHERE contype = 'f' AND confrelid = 'code_versions'::regclass
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tbl, r.conname);
  END LOOP;
END $$;

ALTER TABLE verification_runs
  ADD CONSTRAINT verification_runs_verified_version_fkey
  FOREIGN KEY (change_id, sha) REFERENCES verified_versions(change_id, sha);
ALTER TABLE decisions
  ADD CONSTRAINT decisions_verified_version_fkey
  FOREIGN KEY (change_id, sha) REFERENCES verified_versions(change_id, sha);
ALTER TABLE shipments
  ADD CONSTRAINT shipments_verified_version_fkey
  FOREIGN KEY (change_id, sha) REFERENCES verified_versions(change_id, sha);
ALTER TABLE undos
  ADD CONSTRAINT undos_verified_version_fkey
  FOREIGN KEY (change_id, revert_sha) REFERENCES verified_versions(change_id, sha);

CREATE OR REPLACE FUNCTION proofloop_record_code_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO verified_versions (change_id, sha) VALUES (NEW.change_id, NEW.sha) ON CONFLICT DO NOTHING;
  UPDATE changes SET final_sha = NEW.sha, updated_at = now() WHERE id = NEW.change_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'proofloop: no change for saved version';
  END IF;
  RETURN NEW;
END $$;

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
  IF NEW.merge_sha IS NULL THEN RAISE EXCEPTION 'proofloop: a shipment needs the live saved version'; END IF;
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

CREATE OR REPLACE FUNCTION proofloop_protect_shipment_update() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r verification_runs%ROWTYPE;
BEGIN
  IF NEW.change_id <> OLD.change_id OR NEW.sha <> OLD.sha
     OR NEW.verification_run_id <> OLD.verification_run_id
     OR NEW.decision_id IS DISTINCT FROM OLD.decision_id
     OR NEW.merge_sha IS DISTINCT FROM OLD.merge_sha
     OR NEW.shipped_at <> OLD.shipped_at THEN
    RAISE EXCEPTION 'proofloop: a shipment cannot be rewritten';
  END IF;
  IF NEW.post_ship_run_id IS DISTINCT FROM OLD.post_ship_run_id AND NEW.post_ship_run_id IS NOT NULL THEN
    SELECT * INTO r FROM verification_runs WHERE id = NEW.post_ship_run_id;
    IF NOT FOUND OR r.change_id <> OLD.change_id OR r.sha <> NEW.merge_sha OR r.purpose <> 'AFTER_SHIPPING' THEN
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

CREATE OR REPLACE FUNCTION proofloop_after_shipment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE changes SET status = 'SHIPPED', updated_at = now() WHERE id = NEW.change_id;
  INSERT INTO jobs (id, dedupe_key, type, payload)
  VALUES ('job_' || encode(gen_random_bytes(16), 'hex'), 'post-ship:' || NEW.change_id || ':' || NEW.merge_sha,
          'POST_SHIP_VERIFICATION', jsonb_build_object('changeId', NEW.change_id, 'sha', NEW.sha, 'mergeSha', NEW.merge_sha))
  ON CONFLICT (dedupe_key) DO NOTHING;
  INSERT INTO jobs (id, dedupe_key, type, payload)
  VALUES ('job_' || encode(gen_random_bytes(16), 'hex'), 'notify-shipped:' || NEW.change_id,
          'NOTIFY', jsonb_build_object('noticeKind', 'SHIPPED', 'changeId', NEW.change_id))
  ON CONFLICT (dedupe_key) DO NOTHING;
  RETURN NEW;
END $$;
