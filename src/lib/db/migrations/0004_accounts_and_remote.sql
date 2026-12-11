-- Account keys, helper address and the address of the project's saved files.
ALTER TABLE users ADD COLUMN IF NOT EXISTS github_key_encrypted text;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS helper_base_url text;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS git_url text;

-- An undo check can name a reverted version that is not the change's original final version.
CREATE OR REPLACE FUNCTION proofloop_enforce_undo() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s shipments%ROWTYPE; c changes%ROWTYPE; r verification_runs%ROWTYPE; vc verification_contracts%ROWTYPE;
BEGIN
  SELECT * INTO s FROM shipments WHERE id = NEW.shipment_id FOR UPDATE;
  IF NOT FOUND OR s.change_id <> NEW.change_id OR s.undone_at IS NOT NULL THEN
    RAISE EXCEPTION 'proofloop: this change has not been shipped or is already undone';
  END IF;
  SELECT * INTO c FROM changes WHERE id = NEW.change_id FOR UPDATE;
  IF c.status <> 'SHIPPED' THEN RAISE EXCEPTION 'proofloop: only a shipped change can be undone'; END IF;
  IF NOT EXISTS (SELECT 1 FROM verified_versions WHERE change_id = NEW.change_id AND sha = NEW.revert_sha) THEN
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
