export type ProjectRow = {
  id: string;
  owner_user_id: string;
  github_owner: string;
  github_name: string;
  default_branch: string;
  base_url: string | null;
  helper_name: string | null;
  helper_base_url: string | null;
  helper_key_set: boolean;
  contract_status: string;
  owned_tables: string[];
  git_url: string | null;
};

export type ChangeRow = {
  id: string;
  project_id: string;
  requested_by: string;
  request_text: string;
  status: string;
  base_sha: string;
  final_sha: string | null;
  risk_level: string | null;
  risk_reasons: string[];
  attempts: number;
  contract_id: string | null;
  decision_kind: string | null;
  why_key: string | null;
  why_text: string | null;
  stop_reason: string | null;
};

export type ShipmentRow = {
  id: string;
  change_id: string;
  sha: string;
  verification_run_id: string;
  decision_id: string | null;
  merge_sha: string | null;
  post_ship_run_id: string | null;
  undone_at: Date | null;
};

export type VerificationRunRow = {
  id: string;
  change_id: string;
  sha: string;
  purpose: string;
  contract_id: string | null;
  contract_hash: string;
  status: string;
  exit_code: number | null;
  command_output: string | null;
  console_notes: unknown[];
  pages_opened: unknown[];
  network_activity: unknown[];
  manifest_hash: string | null;
  voided_at: Date | null;
  failure_reason: string | null;
};

export type ContractRow = {
  id: string;
  project_id: string;
  version: number;
  summary: string;
  steps: unknown[];
  commands: unknown[];
  start_command: string;
  contract_hash: string;
  status: string;
};

export type NoticeRow = {
  id: string;
  title: string;
  body: string;
  kind: string;
  change_id: string | null;
  read_at: Date | null;
  created_at: Date;
};
