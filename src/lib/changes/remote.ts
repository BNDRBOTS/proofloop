import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { InternalError } from "../errors";
import type { GitHubClient } from "../github/client";

const exec = promisify(execFile);

async function git(args: string[], cwd?: string): Promise<string> {
  const result = await exec("git", args, { cwd, timeout: 120000, maxBuffer: 4 * 1024 * 1024 });
  return result.stdout.trim();
}

/** Read the exact live saved version from a local Git remote. */
export async function readLocalHead(gitUrl: string, defaultBranch: string): Promise<string> {
  const output = await git(["ls-remote", gitUrl, `refs/heads/${defaultBranch}`]);
  const sha = output.split(/\s+/)[0];
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new InternalError("The live saved version could not be read.");
  return sha;
}

export type RemoteProject = {
  gitUrl: string;
  owner: string;
  name: string;
  defaultBranch: string;
  githubKey: string;
};

/** Save an already checked version as the live version and return its exact saved name. */
export async function publishCheckedChange(
  project: RemoteProject,
  client: GitHubClient,
  branch: string,
  checkedSha: string,
  expectedBaseSha: string,
): Promise<string> {
  if (!/^[0-9a-f]{40}$/.test(checkedSha) || !/^[0-9a-f]{40}$/.test(expectedBaseSha)) {
    throw new InternalError("The checked saved version is unreadable.");
  }
  if (project.gitUrl === client.gitUrl(project.owner, project.name)) {
    let merged = false;
    try {
      const liveSha = await client.headSha(project.owner, project.name, project.defaultBranch);
      if (liveSha !== expectedBaseSha) throw new InternalError("The live version changed while I was checking. Nothing was shipped.");
      const branchSha = await client.headSha(project.owner, project.name, branch);
      if (branchSha !== checkedSha) throw new InternalError("The saved version changed after it was checked. Nothing was shipped.");
      const parents = await client.commitParentShas(project.owner, project.name, checkedSha);
      if (parents[0] !== expectedBaseSha) throw new InternalError("The checked version was not made from the live version. Nothing was shipped.");
      const checkedTree = await client.commitTreeSha(project.owner, project.name, checkedSha);
      const mergeSha = await client.mergeExact(project.owner, project.name, checkedSha, project.defaultBranch);
      merged = true;
      const mergedTree = await client.commitTreeSha(project.owner, project.name, mergeSha);
      if (mergedTree !== checkedTree) throw new InternalError("The live version is not the checked version. I put the earlier version back.");
      return mergeSha;
    } catch (error) {
      if (merged) await restoreLiveVersion(project, client, expectedBaseSha);
      throw error;
    }
  }
  const liveSha = await readLocalHead(project.gitUrl, project.defaultBranch);
  if (liveSha !== expectedBaseSha) throw new InternalError("The live version changed while I was checking. Nothing was shipped.");
  const work = await mkdtemp(join(tmpdir(), "proofloop-ship-"));
  try {
    await git(["clone", "--no-checkout", project.gitUrl, work]);
    await git(["fetch", "origin", `refs/heads/${branch}:refs/remotes/origin/${branch}`], work);
    const branchSha = await git(["rev-parse", `refs/remotes/origin/${branch}`], work);
    if (branchSha !== checkedSha) throw new InternalError("The saved version changed after it was checked. Nothing was shipped.");
    const parents = (await git(["rev-list", "--parents", "-n", "1", checkedSha], work)).split(/\s+/).slice(1);
    if (parents[0] !== expectedBaseSha) throw new InternalError("The checked version was not made from the live version. Nothing was shipped.");
    await git(["push", "origin", `${checkedSha}:refs/heads/${project.defaultBranch}`], work);
    return checkedSha;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/** Restore the live project to an earlier exact saved version when recording a shipment fails. */
export async function restoreLiveVersion(project: RemoteProject, client: GitHubClient, sha: string): Promise<void> {
  if (project.gitUrl === client.gitUrl(project.owner, project.name)) {
    await client.request(`/repos/${encodeURIComponent(project.owner)}/${encodeURIComponent(project.name)}/git/refs/heads/${encodeURIComponent(project.defaultBranch)}`, {
      method: "PATCH",
      body: { sha, force: true },
    });
    return;
  }
  const work = await mkdtemp(join(tmpdir(), "proofloop-restore-"));
  try {
    await git(["clone", "--no-checkout", project.gitUrl, work]);
    await git(["push", "--force", "origin", `${sha}:refs/heads/${project.defaultBranch}`], work);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/** Put the live project back to the saved version before the shipped one, and return the new exact saved name. */
export async function revertShippedChange(
  project: RemoteProject,
  client: GitHubClient,
  mergeSha: string,
): Promise<string> {
  if (project.gitUrl === client.gitUrl(project.owner, project.name)) {
    return client.createRevertCommit(project.owner, project.name, mergeSha, project.defaultBranch);
  }
  const work = await mkdtemp(join(tmpdir(), "proofloop-undo-"));
  try {
    await git(["clone", "--no-checkout", project.gitUrl, work]);
    await git(["fetch", "origin", `${mergeSha}`], work);
    const parents = (await git(["rev-list", "--parents", "-n", "1", mergeSha], work)).split(/\s+/);
    await git(["checkout", "-b", "proofloop-undo", mergeSha], work);
    await git(["config", "user.name", "ProofLoop Helper"], work);
    await git(["config", "user.email", "helper@proofloop.local"], work);
    if (parents.length > 2) await git(["revert", "--no-edit", "-m", "1", mergeSha], work);
    else await git(["revert", "--no-edit", mergeSha], work);
    const sha = await git(["rev-parse", "HEAD"], work);
    await git(["push", "origin", `HEAD:refs/heads/${project.defaultBranch}`], work);
    return sha;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
