import "server-only";
import { cookies } from "next/headers";
import { pool } from "./db/client";
import { decryptSecret, encryptSecret, hashSessionToken, newId, newSessionToken, sha256 } from "./crypto";
import { GitHubClient } from "./github/client";
import { InternalError, UserFacingError } from "./errors";

const COOKIE = "proofloop_session";

export type SignedInUser = {
  id: string;
  githubId: number;
  githubLogin: string;
  displayName: string;
  avatarUrl: string | null;
  githubKey: string;
};

type UserRow = {
  id: string;
  github_id: number;
  github_login: string;
  display_name: string;
  avatar_url: string | null;
  github_key_encrypted: string;
};

export async function signInWithGitHubKey(accessKey: string): Promise<void> {
  const key = accessKey.trim();
  if (key.length < 10) throw new UserFacingError("actionFailed", "opening your account");
  const github = await new GitHubClient(key).currentUser();
  const id = newId("usr");
  const encrypted = encryptSecret(key);
  await pool.query(
    `INSERT INTO users (id, github_id, github_login, display_name, avatar_url, github_key_encrypted)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (github_id) DO UPDATE SET github_login = EXCLUDED.github_login,
       display_name = EXCLUDED.display_name, avatar_url = EXCLUDED.avatar_url,
       github_key_encrypted = EXCLUDED.github_key_encrypted`,
    [id, github.id, github.login, github.name ?? github.login, github.avatarUrl, encrypted],
  );
  const row = await pool.query<{ id: string }>("SELECT id FROM users WHERE github_id = $1", [github.id]);
  const token = newSessionToken();
  await pool.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '30 days')`,
    [hashSessionToken(token), row.rows[0].id],
  );
  const jar = await cookies();
  jar.set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
}

export async function currentUser(): Promise<SignedInUser | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const result = await pool.query<UserRow>(
    `SELECT u.id, u.github_id, u.github_login, u.display_name, u.avatar_url, u.github_key_encrypted
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashSessionToken(token)],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    githubId: row.github_id,
    githubLogin: row.github_login,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    githubKey: decryptSecret(row.github_key_encrypted),
  };
}

export async function requireUser(): Promise<SignedInUser> {
  const user = await currentUser();
  if (!user) throw new UserFacingError("notSignedIn", "opening this page");
  return user;
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await pool.query("DELETE FROM sessions WHERE token_hash = $1", [hashSessionToken(token)]);
  jar.delete(COOKIE);
}

export function githubClientFor(user: SignedInUser): GitHubClient {
  return new GitHubClient(user.githubKey);
}

export async function helperKeyFor(projectId: string): Promise<string> {
  const result = await pool.query<{ encrypted_value: string }>(
    "SELECT encrypted_value FROM encrypted_secrets WHERE project_id = $1 AND kind = 'HELPER'",
    [projectId],
  );
  const row = result.rows[0];
  if (!row) throw new InternalError("The helper key is not saved for this project.");
  return decryptSecret(row.encrypted_value);
}

export async function assertProjectOwner(projectId: string, userId: string): Promise<void> {
  const result = await pool.query("SELECT 1 FROM projects WHERE id = $1 AND owner_user_id = $2", [projectId, userId]);
  if (result.rowCount === 0) throw new UserFacingError("loadFailed", "opening this project");
}
