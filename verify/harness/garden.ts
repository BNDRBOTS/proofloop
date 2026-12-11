import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { VerificationContract } from "../../src/lib/contract";

export type GardenRemote = { root: string; app: string; bare: string; baseSha: string; contract: VerificationContract };

function git(args: string[], cwd?: string): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

export const originalPage = "<!doctype html><html><body><h1>Welcome to ProofLoop.</h1><p>The garden gate is open.</p><button>Say hello</button></body></html>";
export const changedPage = "<!doctype html><html><body><h1>Welcome to the garden.</h1><p>The garden gate is open.</p><button>Say hello</button></body></html>";

export function gardenContract(expect = "The garden gate is open", picture = true): VerificationContract {
  return {
    summary: "I will open the garden page, look for the garden gate, use the button, and take pictures.",
    steps: [
      { id: "open", page: "/", action: "Open the first page", expect: "The page opens and shows the main heading", picture },
      { id: "look", page: "/", action: "Look for what you asked for", expect, picture },
      { id: "click", page: "/", action: "Use the main button", expect: "The page answers without an error", picture },
    ],
    commands: [],
    startCommand: "node server.js",
  };
}

export function makeGardenRemote(name: string, contract = gardenContract()): GardenRemote {
  const root = resolve(process.cwd(), ".proofloop-data/verify", name);
  const app = resolve(root, "app");
  const bare = resolve(root, "remote.git");
  rmSync(root, { recursive: true, force: true });
  mkdirSync(resolve(app, "app"), { recursive: true });
  mkdirSync(resolve(app, "verify"), { recursive: true });
  mkdirSync(resolve(app, "proofloop"), { recursive: true });
  writeFileSync(resolve(app, "app/page.html"), originalPage);
  writeFileSync(resolve(app, "server.js"), `const http=require("node:http");const fs=require("node:fs");const path=require("node:path");http.createServer((req,res)=>{res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});res.end(fs.readFileSync(path.join(__dirname,"app/page.html")))}).listen(Number(process.env.PORT||3000),"127.0.0.1");\n`);
  writeFileSync(resolve(app, "verify/contract.json"), JSON.stringify(contract, null, 2));
  writeFileSync(resolve(app, "proofloop/owned-tables.json"), JSON.stringify({ tables: [] }));
  git(["init", "-b", "main"], app);
  git(["config", "user.name", "Garden Owner"], app);
  git(["config", "user.email", "garden@example.test"], app);
  git(["add", "-A"], app);
  git(["commit", "-m", "Start the garden"], app);
  execFileSync("git", ["clone", "--bare", app, bare], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  execFileSync("git", ["--git-dir", bare, "symbolic-ref", "HEAD", "refs/heads/main"], { stdio: ["ignore", "pipe", "pipe"] });
  return { root, app, bare, baseSha: git(["rev-parse", "HEAD"], app), contract };
}

export function readRemoteFile(bare: string, path: string, ref = "main"): string {
  return execFileSync("git", ["--git-dir", bare, "show", `${ref}:${path}`], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

export function createBranchWithPage(bare: string, branch: string, page: string, root: string): string {
  const work = resolve(root, `branch-${branch.replace(/\W/g, "-")}`);
  rmSync(work, { recursive: true, force: true });
  execFileSync("git", ["clone", bare, work], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  git(["config", "user.name", "Garden Owner"], work);
  git(["config", "user.email", "garden@example.test"], work);
  git(["checkout", "-b", branch], work);
  writeFileSync(resolve(work, "app/page.html"), page);
  git(["add", "app/page.html"], work);
  git(["commit", "-m", "A checked garden change"], work);
  const sha = git(["rev-parse", "HEAD"], work);
  git(["push", "origin", `HEAD:refs/heads/${branch}`], work);
  return sha;
}
