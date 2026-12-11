import { InternalError } from "../errors";

export type GitHubUser = { id: number; login: string; name: string | null; avatarUrl: string | null };
export type GitHubProject = { owner: string; name: string; defaultBranch: string; baseSha: string; private: boolean };

type RequestOptions = { method?: string; body?: unknown; query?: Record<string, string> };

/** Real GitHub REST API client. Every method performs an actual HTTP request. */
export class GitHubClient {
  private readonly apiBase: string;
  private readonly gitBase: string;

  constructor(private readonly accessKey: string) {
    if (!accessKey) throw new InternalError("A GitHub key is required.");
    this.apiBase = (process.env.GITHUB_API_BASE_URL ?? "https://api.github.com").replace(/\/$/, "");
    this.gitBase = (process.env.GITHUB_GIT_BASE_URL ?? "https://github.com").replace(/\/$/, "");
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const url = new URL(this.apiBase + path);
    for (const [key, value] of Object.entries(options.query ?? {})) url.searchParams.set(key, value);
    const response = await fetch(url, {
      method: options.method ?? "GET",
      headers: {
        Authorization: `Bearer ${this.accessKey}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "ProofLoop",
        ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      throw new InternalError(`GitHub answered ${response.status} for ${path}: ${detail}`);
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  async currentUser(): Promise<GitHubUser> {
    try {
      const raw = await this.request<{ id: number; login: string; name: string | null; avatar_url: string | null }>("/user");
      return { id: raw.id, login: raw.login, name: raw.name, avatarUrl: raw.avatar_url };
    } catch (error) {
      const installationAnswer = error instanceof InternalError
        && error.message.includes("answered 403 for /user")
        && error.message.includes("Resource not accessible by integration");
      if (!installationAnswer) throw error;
      const repository = process.env.GITHUB_REPOSITORY;
      const actor = process.env.GITHUB_ACTOR;
      const parts = repository?.split("/") ?? [];
      if (!actor || parts.length < 2 || !parts[0] || !parts[1]) throw error;
      await this.request(`/repos/${encodeURIComponent(parts[0])}/${encodeURIComponent(parts[1])}`);
      const raw = await this.request<{ id: number; login: string; name: string | null; avatar_url: string | null }>(`/users/${encodeURIComponent(actor)}`);
      return { id: raw.id, login: raw.login, name: raw.name, avatarUrl: raw.avatar_url };
    }
  }

  async project(owner: string, name: string): Promise<GitHubProject> {
    const raw = await this.request<{ default_branch: string; private: boolean }>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`);
    const ref = await this.request<{ object: { sha: string } }>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/git/ref/heads/${encodeURIComponent(raw.default_branch)}`);
    return { owner, name, defaultBranch: raw.default_branch, baseSha: ref.object.sha, private: raw.private };
  }

  async readFile(owner: string, name: string, path: string, ref: string): Promise<string | null> {
    try {
      const raw = await this.request<{ content: string; encoding: string }>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/contents/${path.split("/").map(encodeURIComponent).join("/")}`,
        { query: { ref } },
      );
      if (raw.encoding !== "base64") throw new InternalError("GitHub returned an unexpected file encoding.");
      return Buffer.from(raw.content, "base64").toString("utf8");
    } catch (error) {
      if (error instanceof InternalError && error.message.includes("answered 404")) return null;
      throw error;
    }
  }

  async listDirectory(owner: string, name: string, path: string, ref: string): Promise<{ name: string; type: string }[]> {
    try {
      const raw = await this.request<{ name: string; type: string }[]>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/contents/${path.split("/").map(encodeURIComponent).join("/")}`,
        { query: { ref } },
      );
      return Array.isArray(raw) ? raw : [];
    } catch (error) {
      if (error instanceof InternalError && error.message.includes("answered 404")) return [];
      throw error;
    }
  }

  async detectVerificationSuite(owner: string, name: string, ref: string): Promise<{ exists: boolean; contract: unknown | null }> {
    const entries = await this.listDirectory(owner, name, "verify", ref);
    if (entries.length === 0) return { exists: false, contract: null };
    const raw = await this.readFile(owner, name, "verify/contract.json", ref);
    return { exists: true, contract: raw ? JSON.parse(raw) : null };
  }

  async ownedTables(owner: string, name: string, ref: string): Promise<string[]> {
    const raw = await this.readFile(owner, name, "proofloop/owned-tables.json", ref);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { tables?: unknown };
    if (!Array.isArray(parsed.tables)) return [];
    return parsed.tables.filter((value): value is string => typeof value === "string").map((value) => value.toLowerCase());
  }

  /** Clean git URL; authentication is passed with a short-lived http header, never stored in the URL. */
  gitUrl(owner: string, name: string): string {
    return `${this.gitBase}/${encodeURIComponent(owner)}/${encodeURIComponent(name)}.git`;
  }

  gitAuthArgs(): string[] {
    const encoded = Buffer.from(`x-access-token:${this.accessKey}`).toString("base64");
    return ["-c", `http.extraheader=AUTHORIZATION: basic ${encoded}`];
  }

  async putFile(owner: string, name: string, path: string, content: string, branch: string, message: string): Promise<string> {
    const result = await this.request<{ commit: { sha: string } }>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/contents/${path.split("/").map(encodeURIComponent).join("/")}`,
      {
        method: "PUT",
        body: { message, content: Buffer.from(content, "utf8").toString("base64"), branch },
      },
    );
    return result.commit.sha;
  }

  async createCommit(
    owner: string,
    name: string,
    input: { baseSha: string; message: string; files: { path: string; content: string }[]; branch: string },
  ): Promise<string> {
    const repo = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
    const base = await this.request<{ tree: { sha: string } }>(`${repo}/git/commits/${input.baseSha}`);
    const treeEntries: { path: string; mode: "100644"; type: "blob"; sha: string }[] = [];
    for (const file of input.files) {
      const blob = await this.request<{ sha: string }>(`${repo}/git/blobs`, {
        method: "POST",
        body: { content: Buffer.from(file.content, "utf8").toString("base64"), encoding: "base64" },
      });
      treeEntries.push({ path: file.path, mode: "100644", type: "blob", sha: blob.sha });
    }
    const tree = await this.request<{ sha: string }>(`${repo}/git/trees`, {
      method: "POST",
      body: { base_tree: base.tree.sha, tree: treeEntries },
    });
    const commit = await this.request<{ sha: string }>(`${repo}/git/commits`, {
      method: "POST",
      body: { message: input.message, tree: tree.sha, parents: [input.baseSha] },
    });
    await this.request(`${repo}/git/refs`, {
      method: "POST",
      body: { ref: `refs/heads/${input.branch}`, sha: commit.sha },
    });
    return commit.sha;
  }

  async headSha(owner: string, name: string, branch: string): Promise<string> {
    const safeBranch = branch.split("/").map(encodeURIComponent).join("/");
    const result = await this.request<{ object: { sha: string } }>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/git/ref/heads/${safeBranch}`,
    );
    if (!/^[0-9a-f]{40}$/.test(result.object.sha)) throw new InternalError("GitHub returned an unreadable saved version.");
    return result.object.sha;
  }

  async commitTreeSha(owner: string, name: string, sha: string): Promise<string> {
    const result = await this.request<{ tree: { sha: string } }>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/git/commits/${encodeURIComponent(sha)}`,
    );
    return result.tree.sha;
  }

  async commitParentShas(owner: string, name: string, sha: string): Promise<string[]> {
    const result = await this.request<{ parents?: { sha: string }[] }>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/git/commits/${encodeURIComponent(sha)}`,
    );
    return Array.isArray(result.parents) ? result.parents.map((parent) => parent.sha) : [];
  }

  /** Save an exact checked saved version. A movable name is never used as the merge head. */
  async mergeExact(owner: string, name: string, checkedSha: string, baseBranch: string): Promise<string> {
    if (!/^[0-9a-f]{40}$/.test(checkedSha)) throw new InternalError("The checked saved version is unreadable.");
    const result = await this.request<{ sha: string }>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/merges`, {
      method: "POST",
      body: { base: baseBranch, head: checkedSha, commit_message: "Ship this checked change" },
    });
    if (!/^[0-9a-f]{40}$/.test(result.sha)) throw new InternalError("The live saved version was not returned.");
    return result.sha;
  }

  async createRevertCommit(owner: string, name: string, mergeSha: string, branch: string): Promise<string> {
    const repo = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
    const merge = await this.request<{ parents: { sha: string }[] }>(`${repo}/git/commits/${mergeSha}`);
    const firstParent = merge.parents[0];
    if (!firstParent) throw new InternalError("The shipped change has no earlier saved version.");
    const parent = await this.request<{ tree: { sha: string } }>(`${repo}/git/commits/${firstParent.sha}`);
    const commit = await this.request<{ sha: string }>(`${repo}/git/commits`, {
      method: "POST",
      body: { message: "Undo this change", tree: parent.tree.sha, parents: [mergeSha] },
    });
    await this.request(`${repo}/git/refs/heads/${encodeURIComponent(branch)}`, {
      method: "PATCH",
      body: { sha: commit.sha, force: true },
    });
    return commit.sha;
  }
}
