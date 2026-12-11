import { customType, pgTable, text, timestamp, jsonb, integer, boolean, bigint, primaryKey, index } from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  githubId: bigint("github_id", { mode: "number" }).notNull().unique(),
  githubLogin: text("github_login").notNull(),
  displayName: text("display_name").notNull(),
  avatarUrl: text("avatar_url"),
  githubKeyEncrypted: text("github_key_encrypted"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("sessions_user_id_idx").on(table.userId)]);

export const projects = pgTable("projects", {
  id: text("id").primaryKey(),
  ownerUserId: text("owner_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  githubOwner: text("github_owner").notNull(),
  githubName: text("github_name").notNull(),
  defaultBranch: text("default_branch").notNull().default("main"),
  baseUrl: text("base_url"),
  helperName: text("helper_name"),
  helperBaseUrl: text("helper_base_url"),
  gitUrl: text("git_url"),
  helperKeySet: boolean("helper_key_set").notNull().default(false),
  contractStatus: text("contract_status").notNull().default("NONE"),
  ownedTables: text("owned_tables").array().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const encryptedSecrets = pgTable("encrypted_secrets", {
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  encryptedValue: text("encrypted_value").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [primaryKey({ columns: [table.projectId, table.kind] })]);

export const verificationContracts = pgTable("verification_contracts", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  summary: text("summary").notNull(),
  steps: jsonb("steps").notNull().$type<unknown[]>().default([]),
  commands: jsonb("commands").notNull().$type<unknown[]>().default([]),
  startCommand: text("start_command").notNull().default("pnpm start"),
  contractHash: text("contract_hash").notNull(),
  status: text("status").notNull(),
  proposedAt: timestamp("proposed_at", { withTimezone: true }).notNull().defaultNow(),
  agreedAt: timestamp("agreed_at", { withTimezone: true }),
  agreedBy: text("agreed_by").references(() => users.id),
}, (table) => [index("verification_contracts_project_id_idx").on(table.projectId, table.version)]);

export const changes = pgTable("changes", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  requestedBy: text("requested_by").notNull().references(() => users.id),
  requestText: text("request_text").notNull(),
  status: text("status").notNull().default("PREPARING"),
  baseSha: text("base_sha").notNull(),
  finalSha: text("final_sha"),
  riskLevel: text("risk_level"),
  riskReasons: jsonb("risk_reasons").notNull().$type<string[]>().default([]),
  attempts: integer("attempts").notNull().default(0),
  contractId: text("contract_id").references(() => verificationContracts.id),
  decisionKind: text("decision_kind"),
  whyKey: text("why_key"),
  whyText: text("why_text"),
  stopReason: text("stop_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("changes_project_id_idx").on(table.projectId, table.createdAt),
  index("changes_status_idx").on(table.status),
]);

export const codeVersions = pgTable("code_versions", {
  changeId: text("change_id").notNull().references(() => changes.id, { onDelete: "cascade" }),
  sha: text("sha").notNull(),
  diffText: text("diff_text").notNull(),
  changedFiles: jsonb("changed_files").notNull().$type<unknown[]>(),
  ownedTables: text("owned_tables").array().notNull().default([]),
  changedLines: integer("changed_lines").notNull().default(0),
  deletedFiles: text("deleted_files").array().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [primaryKey({ columns: [table.changeId, table.sha] })]);

export const verificationRuns = pgTable("verification_runs", {
  id: text("id").primaryKey(),
  changeId: text("change_id").notNull().references(() => changes.id, { onDelete: "cascade" }),
  sha: text("sha").notNull(),
  purpose: text("purpose").notNull().default("CHANGE"),
  contractId: text("contract_id").references(() => verificationContracts.id),
  contractHash: text("contract_hash").notNull(),
  status: text("status").notNull().default("PENDING"),
  exitCode: integer("exit_code"),
  commandOutput: text("command_output"),
  consoleNotes: jsonb("console_notes").notNull().$type<unknown[]>().default([]),
  pagesOpened: jsonb("pages_opened").notNull().$type<unknown[]>().default([]),
  networkActivity: jsonb("network_activity").notNull().$type<unknown[]>().default([]),
  manifestHash: text("manifest_hash"),
  voidedAt: timestamp("voided_at", { withTimezone: true }),
  failureReason: text("failure_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
}, (table) => [index("verification_runs_change_sha_idx").on(table.changeId, table.sha, table.status)]);

export const evidenceArtifacts = pgTable("evidence_artifacts", {
  id: text("id").primaryKey(),
  runId: text("run_id").notNull().references(() => verificationRuns.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  name: text("name").notNull(),
  mimeType: text("mime_type").notNull(),
  content: bytea("content").notNull(),
  sha256: text("sha256").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("evidence_artifacts_run_id_idx").on(table.runId, table.name)]);

export const decisions = pgTable("decisions", {
  id: text("id").primaryKey(),
  changeId: text("change_id").notNull().references(() => changes.id, { onDelete: "cascade" }),
  sha: text("sha").notNull(),
  decidedBy: text("decided_by").notNull().references(() => users.id),
  choice: text("choice").notNull(),
  reasonKey: text("reason_key").notNull(),
  whyText: text("why_text").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const shipments = pgTable("shipments", {
  id: text("id").primaryKey(),
  changeId: text("change_id").notNull().unique().references(() => changes.id, { onDelete: "cascade" }),
  sha: text("sha").notNull(),
  verificationRunId: text("verification_run_id").notNull().references(() => verificationRuns.id),
  decisionId: text("decision_id").references(() => decisions.id),
  mergeSha: text("merge_sha"),
  shippedAt: timestamp("shipped_at", { withTimezone: true }).notNull().defaultNow(),
  postShipRunId: text("post_ship_run_id").references(() => verificationRuns.id),
  undoneAt: timestamp("undone_at", { withTimezone: true }),
});

export const undos = pgTable("undos", {
  changeId: text("change_id").primaryKey().references(() => changes.id, { onDelete: "cascade" }),
  shipmentId: text("shipment_id").notNull().references(() => shipments.id),
  revertSha: text("revert_sha").notNull(),
  verificationRunId: text("verification_run_id").notNull().references(() => verificationRuns.id),
  undoneAt: timestamp("undone_at", { withTimezone: true }).notNull().defaultNow(),
});

export const verifiedVersions = pgTable("verified_versions", {
  changeId: text("change_id").notNull().references(() => changes.id, { onDelete: "cascade" }),
  sha: text("sha").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [primaryKey({ columns: [table.changeId, table.sha] })]);

export const jobs = pgTable("jobs", {
  id: text("id").primaryKey(),
  dedupeKey: text("dedupe_key").notNull().unique(),
  type: text("type").notNull(),
  payload: jsonb("payload").notNull().$type<Record<string, unknown>>(),
  status: text("status").notNull().default("READY"),
  availableAt: timestamp("available_at", { withTimezone: true }).notNull().defaultNow(),
  attempts: integer("attempts").notNull().default(0),
  lockedAt: timestamp("locked_at", { withTimezone: true }),
  lockedBy: text("locked_by"),
  lastError: text("last_error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
}, (table) => [index("jobs_ready_idx").on(table.status, table.availableAt, table.createdAt)]);

export const notifications = pgTable("notifications", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  changeId: text("change_id").references(() => changes.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  body: text("body").notNull(),
  kind: text("kind").notNull(),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("notifications_user_id_idx").on(table.userId, table.readAt, table.createdAt)]);

export const schema = {
  users, sessions, projects, encryptedSecrets, verificationContracts, changes, codeVersions,
  verificationRuns, evidenceArtifacts, decisions, shipments, undos, verifiedVersions, jobs, notifications,
};
