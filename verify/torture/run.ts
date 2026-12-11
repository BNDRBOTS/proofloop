import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { Socket } from "node:net";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { runAgentLoop } from "../../src/lib/agent/runtime";
import { classifyDiff, RISK_RULES } from "../../src/lib/risk";
import { createSandbox, type Sandbox } from "../../src/lib/sandbox";
import { GitHubClient } from "../../src/lib/github/client";
import { publishCheckedChange as publishCheckedChangeImpl, readLocalHead, type RemoteProject } from "../../src/lib/changes/remote";
import { changedPage, createBranchWithPage, makeGardenRemote } from "../harness/garden";
import * as finalSha from "../final-sha";
import { lastCommitIndependence, lastSavedVersionFiles } from "../integrity/independence";
import {
  commitTempGitFile, createTempGitRepo, runChecks, startResponseHelper, textMessage,
  toolMessage, withFakeDocker, writeFakeDocker, type ResponseHelper, type TortureCheck,
} from "./harness";

const publishCheckedChange = publishCheckedChangeImpl as unknown as (...args: unknown[]) => Promise<string>;
const assertFinalSha = finalSha.assertFinalSha as unknown as (options?: Record<string, unknown>) => void;
const recordFinalShaVerification = (finalSha as unknown as { recordFinalShaVerification?: (options: Record<string, unknown>) => void }).recordFinalShaVerification;
const env = process.env as Record<string, string | undefined>;
env.NODE_ENV = "test";
env.PROOFLOOP_SANDBOX = "local";
env.PROOFLOOP_MASTER_KEY ??= "0".repeat(64);

function git(args: string[], cwd?: string): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

async function readJson(request: import("node:http").IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) as Record<string, unknown> : {};
}

type GitHubStub = {
  port: number;
  apiBase: string;
  gitBase: string;
  refs: Record<string, string>;
  trees: Record<string, string>;
  merges: Record<string, unknown>[];
  restores: Record<string, unknown>[];
  stop: () => Promise<void>;
};

async function startGitHubStub(input: {
  refs: Record<string, string>;
  trees: Record<string, string>;
  mergeSha: string;
  parents?: Record<string, string[]>;
}): Promise<GitHubStub> {
  const state = {
    ...input,
    parents: input.parents ?? {},
    merges: [] as Record<string, unknown>[],
    restores: [] as Record<string, unknown>[],
  };
  const sockets = new Set<Socket>();
  const server: Server = createServer(async (request, response) => {
    const path = decodeURIComponent((request.url ?? "").split("?")[0]);
    const json = (value: unknown, status = 200) => { response.writeHead(status, { "Content-Type": "application/json" }); response.end(JSON.stringify(value)); };
    if (request.method === "GET" && path === "/user") {
      json({ message: "Resource not accessible by integration" }, 403);
      return;
    }
    if (request.method === "GET" && path === "/repos/garden/remote") {
      json({ default_branch: "main", private: false });
      return;
    }
    if (request.method === "GET" && path === "/users/torture-actor") {
      json({ id: 424242, login: "torture-actor", name: "Torture Actor", avatar_url: null });
      return;
    }
    if (request.method === "GET" && path.startsWith("/repos/garden/remote/git/ref/heads/")) {
      const ref = path.slice("/repos/garden/remote/git/ref/heads/".length);
      json({ object: { sha: state.refs[ref] } });
      return;
    }
    if (request.method === "GET" && path.startsWith("/repos/garden/remote/git/commits/")) {
      const sha = path.slice("/repos/garden/remote/git/commits/".length);
      json({
        tree: { sha: state.trees[sha] ?? "unknown-tree" },
        parents: (state.parents[sha] ?? []).map((parent) => ({ sha: parent })),
      });
      return;
    }
    if (request.method === "POST" && path === "/repos/garden/remote/merges") {
      state.merges.push(await readJson(request));
      json({ sha: state.mergeSha });
      return;
    }
    if (request.method === "PATCH" && path === "/repos/garden/remote/git/refs/heads/main") {
      state.restores.push(await readJson(request));
      json({});
      return;
    }
    json({ message: `unexpected ${request.method} ${path}` }, 404);
  });
  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("The GitHub test address is missing.");
  const base = `http://127.0.0.1:${address.port}`;
  return {
    port: address.port,
    apiBase: base,
    gitBase: base,
    refs: state.refs,
    trees: state.trees,
    merges: state.merges,
    restores: state.restores,
    stop: async () => {
      for (const socket of sockets) socket.destroy();
      sockets.clear();
      server.closeAllConnections?.();
      await new Promise<void>((done) => server.close(() => done()));
    },
  };
}

async function withGitHubStub<T>(stub: GitHubStub, fn: () => Promise<T>): Promise<T> {
  const oldApi = env.GITHUB_API_BASE_URL;
  const oldGit = env.GITHUB_GIT_BASE_URL;
  env.GITHUB_API_BASE_URL = stub.apiBase;
  env.GITHUB_GIT_BASE_URL = stub.gitBase;
  try { return await fn(); }
  finally {
    if (oldApi === undefined) delete env.GITHUB_API_BASE_URL; else env.GITHUB_API_BASE_URL = oldApi;
    if (oldGit === undefined) delete env.GITHUB_GIT_BASE_URL; else env.GITHUB_GIT_BASE_URL = oldGit;
    await stub.stop();
  }
}

function githubProject(client: GitHubClient): RemoteProject {
  return {
    gitUrl: client.gitUrl("garden", "remote"),
    owner: "garden",
    name: "remote",
    defaultBranch: "main",
    githubKey: "torture-key",
  };
}

async function withAgentSandbox<T>(name: string, helper: ResponseHelper, fn: (sandbox: Sandbox) => Promise<T>): Promise<T> {
  const remote = makeGardenRemote(`agent-${name}`);
  const sandbox = await createSandbox({
    id: `agent-${name}`,
    changeId: `agent-${name}`,
    gitUrl: remote.bare,
    baseSha: remote.baseSha,
    workspaceRoot: resolve(".proofloop-data/torture-agent"),
  });
  try {
    return await fn(sandbox);
  } finally {
    await sandbox.dispose();
    await helper.stop();
  }
}

async function expectAgentRejects(name: string, responses: unknown[], maxSteps = 4): Promise<void> {
  const helper = await startResponseHelper(responses);
  await withAgentSandbox(name, helper, async (sandbox) => {
    await assert.rejects(() => runAgentLoop({
      requestText: "Change the heading.", projectName: "garden", sandbox,
      model: { baseUrl: helper.url, apiKey: "torture", model: "torture" }, maxSteps,
    }));
  });
}

const checks: TortureCheck[] = [];

checks.push({
  name: "agent-completion/content-only-answer-without-finish",
  run: () => expectAgentRejects("content", [textMessage("I think the change is done.")]),
});
checks.push({
  name: "agent-completion/max-steps-without-finish",
  run: () => expectAgentRejects("steps", [toolMessage([{ name: "list_files", arguments: { path: "." } }])], 3),
});
checks.push({
  name: "agent-completion/finish-before-work",
  run: () => expectAgentRejects("early", [toolMessage([{ name: "finish", arguments: { summary: "I changed the page." } }])]),
});
checks.push({
  name: "agent-completion/finish-with-blank-summary",
  run: () => expectAgentRejects("blank", [toolMessage([{ name: "finish", arguments: { summary: "   " } }])]),
});
checks.push({
  name: "agent-completion/finish-not-last-tool",
  run: () => expectAgentRejects("order", [toolMessage([
    { name: "write_file", arguments: { path: "app/page.html", content: changedPage } },
    { name: "finish", arguments: { summary: "I changed the page." } },
    { name: "list_files", arguments: { path: "." } },
  ])]),
});
checks.push({
  name: "agent-completion/failed-confirmation-command",
  run: () => expectAgentRejects("failed-command", [
    toolMessage([{ name: "write_file", arguments: { path: "app/page.html", content: changedPage } }]),
    toolMessage([{ name: "run_command", arguments: { command: "node -e \"process.exit(7)\"", timeoutMs: 5000 } }]),
    toolMessage([{ name: "finish", arguments: { summary: "I changed the page." } }]),
  ]),
});
checks.push({
  name: "agent-completion/valid-explicit-finish",
  run: async () => {
    const helper = await startResponseHelper([
      toolMessage([{ name: "list_files", arguments: { path: "." } }]),
      toolMessage([{ name: "write_file", arguments: { path: "app/page.html", content: changedPage } }]),
      toolMessage([{ name: "run_command", arguments: { command: "node -e \"require('fs').readFileSync('app/page.html')\"", timeoutMs: 5000 } }]),
      toolMessage([{ name: "finish", arguments: { summary: "I changed the welcome heading." } }]),
    ]);
    await withAgentSandbox("valid", helper, async (sandbox) => {
      const result = await runAgentLoop({
        requestText: "Change the heading.", projectName: "garden", sandbox,
        model: { baseUrl: helper.url, apiKey: "torture", model: "torture" }, maxSteps: 6,
      });
      assert.equal(result.summary, "I changed the welcome heading.");
      assert.ok(result.toolCalls >= 4);
      assert.match(await sandbox.readFile("app/page.html"), /Welcome to the garden\./);
    });
  },
});

checks.push({
  name: "exact-commit/local-branch-force-updated-after-verification",
  run: async () => {
    const remote = makeGardenRemote("exact-local-tamper");
    const branch = "proofloop/tamper";
    const verified = createBranchWithPage(remote.bare, branch, changedPage, remote.root);
    const tampered = createBranchWithPage(remote.bare, "tamper-source", `${changedPage}<p>Unverified</p>`, remote.root);
    execFileSync("git", ["--git-dir", remote.bare, "update-ref", `refs/heads/${branch}`, tampered], { stdio: "ignore" });
    const client = new GitHubClient("torture-key");
    const project: RemoteProject = { gitUrl: remote.bare, owner: "garden", name: "local", defaultBranch: "main", githubKey: "torture-key" };
    await assert.rejects(() => publishCheckedChange(project, client, branch, verified, remote.baseSha));
    assert.equal(await readLocalHead(remote.bare, "main"), remote.baseSha);
  },
});
checks.push({
  name: "exact-commit/local-live-version-advanced-after-verification",
  run: async () => {
    const remote = makeGardenRemote("exact-local-base");
    const branch = "proofloop/base";
    const verified = createBranchWithPage(remote.bare, branch, changedPage, remote.root);
    const advanced = createBranchWithPage(remote.bare, "other-main", `${changedPage}<p>Other work</p>`, remote.root);
    execFileSync("git", ["--git-dir", remote.bare, "update-ref", "refs/heads/main", advanced], { stdio: "ignore" });
    const client = new GitHubClient("torture-key");
    const project: RemoteProject = { gitUrl: remote.bare, owner: "garden", name: "local", defaultBranch: "main", githubKey: "torture-key" };
    await assert.rejects(() => publishCheckedChange(project, client, branch, verified, remote.baseSha));
    assert.equal(await readLocalHead(remote.bare, "main"), advanced);
  },
});
checks.push({
  name: "exact-commit/github-merges-exact-sha-not-mutable-branch",
  run: async () => {
    const baseSha = "a".repeat(40);
    const verifiedSha = "b".repeat(40);
    const mergeSha = "c".repeat(40);
    const branch = "proofloop/change";
    const stub = await startGitHubStub({
      refs: { main: baseSha, [branch]: verifiedSha },
      trees: { [verifiedSha]: "verified-tree", [mergeSha]: "verified-tree", [baseSha]: "base-tree" },
      mergeSha,
      parents: { [verifiedSha]: [baseSha] },
    });
    await withGitHubStub(stub, async () => {
      const client = new GitHubClient("torture-key");
      const result = await publishCheckedChange(githubProject(client), client, branch, verifiedSha, baseSha);
      assert.equal(result, mergeSha);
      assert.equal(stub.merges.length, 1);
      assert.equal(stub.merges[0].head, verifiedSha, "The live save must name the exact checked version, not a movable name.");
      assert.equal(stub.restores.length, 0);
    });
  },
});
checks.push({
  name: "exact-commit/github-refuses-advanced-live-version",
  run: async () => {
    const baseSha = "a".repeat(40);
    const verifiedSha = "b".repeat(40);
    const advancedSha = "d".repeat(40);
    const mergeSha = "c".repeat(40);
    const branch = "proofloop/change";
    const stub = await startGitHubStub({
      refs: { main: advancedSha, [branch]: verifiedSha },
      trees: { [verifiedSha]: "verified-tree", [mergeSha]: "verified-tree", [baseSha]: "base-tree" },
      mergeSha,
      parents: { [verifiedSha]: [baseSha] },
    });
    await withGitHubStub(stub, async () => {
      const client = new GitHubClient("torture-key");
      await assert.rejects(() => publishCheckedChange(githubProject(client), client, branch, verifiedSha, baseSha));
      assert.equal(stub.merges.length, 0);
    });
  },
});
checks.push({
  name: "exact-commit/github-refuses-changed-branch-head",
  run: async () => {
    const baseSha = "a".repeat(40);
    const verifiedSha = "b".repeat(40);
    const tamperedSha = "e".repeat(40);
    const mergeSha = "c".repeat(40);
    const branch = "proofloop/change";
    const stub = await startGitHubStub({
      refs: { main: baseSha, [branch]: tamperedSha },
      trees: { [verifiedSha]: "verified-tree", [mergeSha]: "verified-tree", [baseSha]: "base-tree" },
      mergeSha,
      parents: { [verifiedSha]: [baseSha] },
    });
    await withGitHubStub(stub, async () => {
      const client = new GitHubClient("torture-key");
      await assert.rejects(() => publishCheckedChange(githubProject(client), client, branch, verifiedSha, baseSha));
      assert.equal(stub.merges.length, 0);
    });
  },
});
checks.push({
  name: "exact-commit/github-restores-when-merge-tree-differs",
  run: async () => {
    const baseSha = "a".repeat(40);
    const verifiedSha = "b".repeat(40);
    const mergeSha = "c".repeat(40);
    const branch = "proofloop/change";
    const stub = await startGitHubStub({
      refs: { main: baseSha, [branch]: verifiedSha },
      trees: { [verifiedSha]: "verified-tree", [mergeSha]: "unverified-tree", [baseSha]: "base-tree" },
      mergeSha,
      parents: { [verifiedSha]: [baseSha] },
    });
    await withGitHubStub(stub, async () => {
      const client = new GitHubClient("torture-key");
      await assert.rejects(() => publishCheckedChange(githubProject(client), client, branch, verifiedSha, baseSha));
      assert.equal(stub.restores.length, 1);
      assert.equal(stub.restores[0].sha, baseSha);
    });
  },
});

checks.push({
  name: "exact-commit/local-refuses-unrelated-parent",
  run: async () => {
    const remote = makeGardenRemote("exact-local-parent");
    const branch = "proofloop/unrelated-parent";
    const tree = git(["rev-parse", `${remote.baseSha}^{tree}`], remote.app);
    const unrelated = execFileSync("git", [
      "--git-dir", remote.bare,
      "-c", "user.name=Torture Owner",
      "-c", "user.email=torture@example.test",
      "commit-tree", tree, "-m", "Unrelated saved version",
    ], { encoding: "utf8" }).trim();
    execFileSync("git", ["--git-dir", remote.bare, "update-ref", `refs/heads/${branch}`, unrelated], { stdio: "ignore" });
    const client = new GitHubClient("torture-key");
    const project: RemoteProject = { gitUrl: remote.bare, owner: "garden", name: "local", defaultBranch: "main", githubKey: "torture-key" };
    await assert.rejects(() => publishCheckedChange(project, client, branch, unrelated, remote.baseSha));
    assert.equal(await readLocalHead(remote.bare, "main"), remote.baseSha);
  },
});
checks.push({
  name: "exact-commit/github-refuses-unrelated-parent",
  run: async () => {
    const baseSha = "a".repeat(40);
    const verifiedSha = "b".repeat(40);
    const mergeSha = "c".repeat(40);
    const otherSha = "f".repeat(40);
    const branch = "proofloop/change";
    const stub = await startGitHubStub({
      refs: { main: baseSha, [branch]: verifiedSha },
      trees: { [verifiedSha]: "verified-tree", [mergeSha]: "verified-tree", [baseSha]: "base-tree" },
      mergeSha,
      parents: { [verifiedSha]: [otherSha] },
    });
    await withGitHubStub(stub, async () => {
      const client = new GitHubClient("torture-key");
      await assert.rejects(() => publishCheckedChange(githubProject(client), client, branch, verifiedSha, baseSha));
      assert.equal(stub.merges.length, 0);
    });
  },
});

checks.push({
  name: "exact-commit/final-sha-rejects-any-later-saved-version",
  run: async () => {
    const first = createTempGitRepo("proofloop-final-sha-", {
      ".gitignore": ".scratch/\n",
      "src/app.txt": "application\n",
      "verify/probe.txt": "verification\n",
      "verify/final-sha-evidence.json": JSON.stringify({ applicationSha: "0".repeat(40), command: "pnpm verify", exit: 0 }, null, 2),
    });
    const baseSha = commitTempGitFile(first.cwd, "verify/final-sha-evidence.json", JSON.stringify({ applicationSha: first.sha, command: "pnpm verify", exit: 0 }, null, 2));
    mkdirSync(resolve(first.cwd, ".scratch"), { recursive: true });
    const recordPath = resolve(first.cwd, ".scratch/final-sha-verification.json");
    if (recordFinalShaVerification) recordFinalShaVerification({ cwd: first.cwd, command: "torture", exit: 0 });
    else writeFileSync(recordPath, JSON.stringify({ sha: baseSha, treeSha: git(["rev-parse", "HEAD^{tree}"], first.cwd), command: "torture", exit: 0 }, null, 2));
    const oldCwd = process.cwd();
    const oldGithubSha = env.GITHUB_SHA;
    const oldExpectedSha = env.PROOFLOOP_EXPECTED_SHA;
    delete env.GITHUB_SHA;
    delete env.PROOFLOOP_EXPECTED_SHA;
    try {
      process.chdir(first.cwd);
      assert.doesNotThrow(() => assertFinalSha({ cwd: first.cwd, expectedSha: baseSha }));
      commitTempGitFile(first.cwd, "verify/probe.txt", "later verification change\n");
      assert.throws(() => assertFinalSha({ cwd: first.cwd, expectedSha: baseSha }), /final|saved version|equal/i);
      commitTempGitFile(first.cwd, "src/app.txt", "later application change\n");
      assert.throws(() => assertFinalSha({ cwd: first.cwd, expectedSha: baseSha }), /final|saved version|equal/i);
      writeFileSync(resolve(first.cwd, "src/app.txt"), "unsaved change\n");
      assert.throws(() => assertFinalSha({ cwd: first.cwd, expectedSha: baseSha }), /clean|unsaved/i);
    } finally {
      process.chdir(oldCwd);
      if (oldGithubSha === undefined) delete env.GITHUB_SHA; else env.GITHUB_SHA = oldGithubSha;
      if (oldExpectedSha === undefined) delete env.PROOFLOOP_EXPECTED_SHA; else env.PROOFLOOP_EXPECTED_SHA = oldExpectedSha;
      rmSync(first.cwd, { recursive: true, force: true });
    }
  },
});

checks.push({
  name: "docker/network-isolation-and-loopback-bridge",
  run: async () => {
    const remote = makeGardenRemote("docker-network");
    const root = resolve(".proofloop-data", "a-very-long-workspace-path-to-expose-absolute-unix-socket-path-limits", "torture-docker");
    mkdirSync(root, { recursive: true });
    const id = "torture-docker";
    const fake = writeFakeDocker();
    fake.workspacePath = resolve(root, id);
    const oldSandbox = env.PROOFLOOP_SANDBOX;
    const oldRoot = env.PROOFLOOP_WORKSPACE_ROOT;
    const oldImage = env.PROOFLOOP_SANDBOX_IMAGE;
    env.PROOFLOOP_SANDBOX = "docker";
    env.PROOFLOOP_WORKSPACE_ROOT = root;
    env.PROOFLOOP_SANDBOX_IMAGE = "proofloop/sandbox:1";
    await withFakeDocker(fake, async () => {
      let sandbox: Sandbox | null = null;
      try {
        sandbox = await createSandbox({ id, changeId: id, gitUrl: remote.bare, baseSha: remote.baseSha, workspaceRoot: root });
        const lines = readFileSync(fake.logPath, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line) as string[]);
        const runArgs = lines.find((line) => line[0] === "run");
        assert.ok(runArgs, "The container was not started.");
        const networkIndex = runArgs.indexOf("--network");
        assert.ok(networkIndex >= 0, "The container has no explicit network setting.");
        assert.equal(runArgs[networkIndex + 1], "none");
        assert.equal(runArgs.includes("host"), false);
        assert.equal(runArgs.some((arg) => arg === "-p" || arg === "--publish" || arg === "--privileged"), false);
        assert.ok(runArgs.includes("--cap-drop") && runArgs.includes("ALL"));
        assert.ok(runArgs.includes("--security-opt") && runArgs.includes("no-new-privileges"));
        const execLines = lines.filter((line) => line[0] === "exec").map((line) => line.join(" "));
        assert.equal(execLines.some((line) => line.includes("git clone")), false, "The initial project copy must happen outside the isolated container.");
        assert.equal(execLines.some((line) => line.includes("git push")), false, "Saving the changed version must happen outside the isolated container.");
        const port = 43000 + Math.floor(Math.random() * 1000);
        const app = await sandbox.startApp("node server.js", port);
        try {
          let response: Response | null = null;
          for (let i = 0; i < 20; i += 1) {
            try { response = await fetch(app.url); if (response.ok) break; } catch {}
            await sleep(100);
          }
          assert.ok(response?.ok, "The isolated workspace's app was not reachable through the loopback bridge.");
          assert.match(await response!.text(), /Welcome to ProofLoop\./);
        } finally {
          await app.stop();
        }
        await sandbox.writeFile("app/page.html", changedPage);
        const saved = await sandbox.commit("Torture container change");
        await sandbox.push("proofloop/docker-torture");
        assert.equal(await readLocalHead(remote.bare, "proofloop/docker-torture"), saved.sha);
        const laterLines = readFileSync(fake.logPath, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line) as string[]);
        const laterExec = laterLines.filter((line) => line[0] === "exec").map((line) => line.join(" "));
        assert.equal(laterExec.some((line) => line.includes("git push")), false, "The isolated container must not perform the save.");
      } finally {
        if (sandbox) await sandbox.dispose();
      }
    });
    if (oldSandbox === undefined) delete env.PROOFLOOP_SANDBOX; else env.PROOFLOOP_SANDBOX = oldSandbox;
    if (oldRoot === undefined) delete env.PROOFLOOP_WORKSPACE_ROOT; else env.PROOFLOOP_WORKSPACE_ROOT = oldRoot;
    if (oldImage === undefined) delete env.PROOFLOOP_SANDBOX_IMAGE; else env.PROOFLOOP_SANDBOX_IMAGE = oldImage;
  },
});

checks.push({
  name: "github-auth/installation-key-resolves-real-actor",
  run: async () => {
    const stub = await startGitHubStub({ refs: {}, trees: {}, mergeSha: "c".repeat(40) });
    await withGitHubStub(stub, async () => {
      const oldActor = env.GITHUB_ACTOR;
      const oldRepository = env.GITHUB_REPOSITORY;
      env.GITHUB_ACTOR = "torture-actor";
      env.GITHUB_REPOSITORY = "garden/remote";
      try {
        const user = await new GitHubClient("installation-key").currentUser();
        assert.equal(user.login, "torture-actor");
        assert.equal(user.id, 424242);
        assert.equal(user.name, "Torture Actor");
      } finally {
        if (oldActor === undefined) delete env.GITHUB_ACTOR; else env.GITHUB_ACTOR = oldActor;
        if (oldRepository === undefined) delete env.GITHUB_REPOSITORY; else env.GITHUB_REPOSITORY = oldRepository;
      }
    });
  },
});

checks.push({
  name: "audit/merge-commit-does-not-look-like-written-verification",
  run: () => {
    const repo = createTempGitRepo("proofloop-merge-audit-", {
      ".gitignore": ".scratch/\n",
      "src/app.txt": "application\n",
      "verify/probe.txt": "verification\n",
      "docs/base.txt": "base\n",
    });
    try {
      git(["checkout", "-b", "feature"], repo.cwd);
      commitTempGitFile(repo.cwd, "verify/probe.txt", "feature verification\n");
      commitTempGitFile(repo.cwd, "src/feature.txt", "feature application\n");
      git(["checkout", "main"], repo.cwd);
      commitTempGitFile(repo.cwd, "docs/main.txt", "main evidence\n");
      git(["merge", "--no-ff", "feature", "-m", "Merge checked work"], repo.cwd);
      const files = lastSavedVersionFiles(repo.cwd);
      assert.equal(files.filter((file) => file.startsWith("verify/")).length, 0);
    } finally {
      rmSync(repo.cwd, { recursive: true, force: true });
    }
  },
});
checks.push({
  name: "audit/merge-resolution-that-writes-verification-is-visible",
  run: () => {
    const repo = createTempGitRepo("proofloop-merge-conflict-", {
      ".gitignore": ".scratch/\n",
      "src/app.txt": "application\n",
      "verify/probe.txt": "base\n",
    });
    try {
      git(["checkout", "-b", "feature"], repo.cwd);
      commitTempGitFile(repo.cwd, "verify/probe.txt", "feature verification\n");
      git(["checkout", "main"], repo.cwd);
      commitTempGitFile(repo.cwd, "verify/probe.txt", "main verification\n");
      try { git(["merge", "--no-ff", "feature", "-m", "Merge conflicting work"], repo.cwd); }
      catch { /* the conflicting merge is expected before resolution */ }
      commitTempGitFile(repo.cwd, "verify/probe.txt", "resolved in the merge\n");
      const files = lastSavedVersionFiles(repo.cwd);
      assert.ok(files.includes("verify/probe.txt"), "A merge that writes verification code must remain visible to I3.");
    } finally {
      rmSync(repo.cwd, { recursive: true, force: true });
    }
  },
});

checks.push({
  name: "audit/reject-mixed-application-and-verification-saved-version",
  run: () => {
    const result = lastCommitIndependence(["src/app/page.tsx", "verify/run-all.ts", "docs/EVIDENCE.md"]);
    assert.equal(result.ok, false);
    assert.deepEqual(result.applicationFiles, ["src/app/page.tsx"]);
    assert.deepEqual(result.verificationFiles, ["verify/run-all.ts"]);
  },
});
checks.push({
  name: "audit/allow-verification-or-audit-only-saved-version",
  run: () => {
    const result = lastCommitIndependence(["verify/run-all.ts", "scripts/phase-audit.ts", "docs/EVIDENCE.md"]);
    assert.equal(result.ok, true);
    assert.deepEqual(result.applicationFiles, []);
    assert.equal(result.verificationFiles.length, 1);
  },
});

checks.push({
  name: "deployment/no-credential-failure",
  run: () => {
    const workflow = readFileSync(".github/workflows/deploy.yml", "utf8");
    assert.match(workflow, /Check deployment details/);
    assert.match(workflow, /FLY_API_TOKEN/);
    assert.match(workflow, /PROOFLOOP_MASTER_KEY/);
    assert.match(workflow, /configured=false/);
    assert.match(workflow, /steps\.config\.outputs\.configured == 'true'/);
    assert.match(workflow, /flyctl secrets set/);
    assert.match(workflow, /api\/health/);
  },
});

checks.push({
  name: "model-service/health-and-restart-harness",
  run: () => {
    const server = readFileSync("verify/harness/model-server.mjs", "utf8");
    const supervisor = readFileSync("verify/harness/model.ts", "utf8");
    const runner = readFileSync("verify/run-all.ts", "utf8");
    assert.match(server, /\/health/);
    assert.match(server, /catch \(error\)/);
    assert.match(server, /validatedInference/);
    assert.match(server, /model\.createContext/);
    assert.match(server, /MODEL_STRICT_GRAMMAR_RECOVERED/);
    assert.match(supervisor, /ensureHealthy/);
    assert.match(supervisor, /detached/);
    assert.match(supervisor, /MODEL_SERVICE_EXIT/);
    assert.match(runner, /await model\.ensureHealthy\(\)/);
    assert.match(runner, /runTortureSuite\(\)[\s\S]*startModelService/);
  },
});

checks.push({
  name: "risk/coverage-boundaries-and-token-forms",
  run: () => {
    assert.ok(RISK_RULES.length >= 6);
    const failures: string[] = [];
    const expectHigh = (label: string, diff: string, owned: string[] = [], whyKey?: string) => {
      try {
        const result = classifyDiff(diff, owned);
        assert.equal(result.level, "HIGH_RISK");
        if (whyKey) assert.equal(result.whyKey, whyKey);
      } catch (error) { failures.push(`${label}: ${error instanceof Error ? error.message : String(error)}`); }
    };
    const expectRoutine = (label: string, diff: string, owned: string[] = []) => {
      try { assert.equal(classifyDiff(diff, owned).level, "ROUTINE"); }
      catch (error) { failures.push(`${label}: ${error instanceof Error ? error.message : String(error)}`); }
    };
    const oneFile = (path: string) => `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n@@ -1 +1 @@\n-old\n+new\n`;
    const authFiles = ["src/auth.ts", "src/sign_in/session.ts", "src/SignInButton.tsx", "src/oauth2-callback.ts", "src/webauthn/passkey.ts", "src/identity-provider.ts", "src/authentication_service.ts"];
    authFiles.forEach((path, i) => expectHigh(`authentication ${i}`, oneFile(path), [], "signIn"));
    const paymentFiles = ["src/PaymentProcessor.ts", "src/payment_intents.ts", "src/credit-card-form.ts", "src/paypal-checkout.ts", "src/billing-address.ts"];
    paymentFiles.forEach((path, i) => expectHigh(`payments ${i}`, oneFile(path), [], "payments"));
    expectHigh("stored person migration file", oneFile("db/migrations/0005_user_profiles.sql"), [], "savedInformation");
    expectHigh("stored person table alter", oneFile("db/schema.sql").replace("+new", "+ALTER TABLE customer_addresses ADD COLUMN line2 text;"), [], "savedInformation");
    expectHigh("stored person update", oneFile("db/schema.sql").replace("+new", "+UPDATE orders SET status = 'paid';"), [], "savedInformation");
    expectHigh("schema qualified delete", oneFile("db/schema.sql").replace("+new", "+DELETE FROM public.user_profiles;"), [], "removesInformation");
    expectHigh("owned person table", oneFile("app/page.html"), ["customer_orders"], "savedInformation");
    expectHigh("owned authentication table", oneFile("app/page.html"), ["auth_sessions"], "signIn");
    expectHigh("owned billing table", oneFile("app/page.html"), ["billing_accounts"], "payments");
    expectHigh("deleted file", "diff --git a/app/old.html b/app/old.html\ndeleted file mode 100644\n--- a/app/old.html\n+++ /dev/null\n@@ -1 +0,0 @@\n-old\n", [], "removesInformation");
    expectHigh("drop column", oneFile("db/schema.sql").replace("+new", "+ALTER TABLE people DROP COLUMN email;"), [], "removesInformation");
    expectHigh("truncate table", oneFile("db/schema.sql").replace("+new", "+TRUNCATE TABLE public.customer_orders;"), [], "removesInformation");
    const tenFiles = Array.from({ length: 10 }, (_, i) => `diff --git a/f${i}.txt b/f${i}.txt\n--- a/f${i}.txt\n+++ b/f${i}.txt\n@@ -1 +1 @@\n-old\n+new\n`).join("");
    const elevenFiles = tenFiles + "diff --git a/f10.txt b/f10.txt\n--- a/f10.txt\n+++ b/f10.txt\n@@ -1 +1 @@\n-old\n+new\n";
    expectRoutine("exactly ten files", tenFiles);
    expectHigh("eleven files", elevenFiles, [], "bigChange");
    const changedLines = (count: number) => "diff --git a/big.txt b/big.txt\n--- a/big.txt\n+++ b/big.txt\n@@ -1,0 +1," + count + " @@\n" + Array.from({ length: count }, () => "+line\n").join("");
    expectRoutine("exactly four hundred lines", changedLines(400));
    expectHigh("four hundred one lines", changedLines(401), [], "bigChange");
    expectRoutine("ordinary page", oneFile("app/page.html"));
    const ordinary = oneFile("app/page.html");
    assert.equal(classifyDiff(ordinary).level, classifyDiff(ordinary).level);
    if (failures.length > 0) throw new Error(failures.join(" | "));
  },
});

export async function runTortureSuite(): Promise<void> {
  const result = await runChecks(checks);
  const category = (prefix: string, marker: string) => {
    const names = checks.filter((check) => check.name.startsWith(prefix)).map((check) => check.name);
    if (names.every((name) => result.passed.has(name))) console.log(marker, `checks ${names.length}`);
  };
  category("agent-completion/", "AGENT_COMPLETION_TORTURE_OK");
  category("exact-commit/", "EXACT_COMMIT_TORTURE_OK");
  category("docker/", "DOCKER_ISOLATION_TORTURE_OK");
  category("audit/", "AUDIT_INDEPENDENCE_TORTURE_OK");
  category("deployment/", "DEPLOYMENT_CONFIG_TORTURE_OK");
  category("model-service/", "MODEL_SERVICE_TORTURE_OK");
  category("github-auth/", "GITHUB_AUTH_TORTURE_OK");
  category("risk/", "RISK_COVERAGE_TORTURE_OK");
  if (result.failures.length > 0) {
    console.log(`TORTURE_FAILED ${result.failures.length}`);
    for (const failure of result.failures) console.log(`TORTURE_DETAIL ${failure}`);
    throw new Error(`TORTURE_FAILED ${result.failures.length}`);
  }
  console.log("TORTURE_OK", `checks ${checks.length}`);
}
