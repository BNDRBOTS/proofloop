-- Project-owned stored information, used by the deterministic risk rules.
ALTER TABLE projects ADD COLUMN owned_tables text[] NOT NULL DEFAULT '{}';
