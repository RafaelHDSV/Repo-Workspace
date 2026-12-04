import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  checkoutRepos,
  discoverGitRepos,
  currentBranchName,
  pullRepos,
} from "../scripts/lib/git.mjs";

function git(cwd, args) {
  const r = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
  });
  if (r.status !== 0) {
    throw new Error(`git ${args.join(" ")} falhou: ${r.stderr || r.stdout}`);
  }
}

describe("git switch", () => {
  /** @type {string} */
  let tmp;
  /** @type {string} */
  let cleanRepo;
  /** @type {string} */
  let dirtyRepo;

  before(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "repo-workspace-git-"));
    cleanRepo = path.join(tmp, "clean");
    dirtyRepo = path.join(tmp, "dirty");

    for (const dir of [cleanRepo, dirtyRepo]) {
      fs.mkdirSync(dir);
      git(dir, ["init"]);
      git(dir, ["config", "user.email", "test@example.com"]);
      git(dir, ["config", "user.name", "Test"]);
      fs.writeFileSync(path.join(dir, "a.txt"), "a");
      git(dir, ["add", "a.txt"]);
      git(dir, ["commit", "-m", "init"]);
      git(dir, ["branch", "-M", "main"]);
      git(dir, ["branch", "feature"]);
    }

    fs.writeFileSync(path.join(dirtyRepo, "dirty.txt"), "x");
  });

  after(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("discoverGitRepos encontra clones com .git", () => {
    const names = discoverGitRepos(tmp);
    assert.deepEqual(names, ["clean", "dirty"]);
  });

  it("checkoutRepos troca branch limpa e pula working tree sujo", () => {
    const result = checkoutRepos({
      branch: "feature",
      repos: ["clean", "dirty"],
      reposRoot: tmp,
    });

    assert.equal(currentBranchName(cleanRepo), "feature");
    assert.equal(result.okCount, 1);
    assert.equal(result.skippedCount, 1);
    assert.equal(result.exitCode, 1);
  });

  it("checkoutRepos marca ok quando já está na branch", () => {
    const result = checkoutRepos({
      branch: "feature",
      repos: ["clean"],
      reposRoot: tmp,
    });
    assert.equal(result.okCount, 1);
    assert.equal(result.exitCode, 0);
  });
});

describe("git pull", () => {
  /** @type {string} */
  let tmp;
  /** @type {string} */
  let bare;
  /** @type {string} */
  let cleanRepo;
  /** @type {string} */
  let dirtyRepo;
  /** @type {string} */
  let detachedRepo;
  /** @type {string} */
  let divergedRepo;
  /** @type {string} */
  let publisher;

  before(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "repo-workspace-pull-"));
    bare = path.join(tmp, "bare.git");
    cleanRepo = path.join(tmp, "clean");
    dirtyRepo = path.join(tmp, "dirty");
    detachedRepo = path.join(tmp, "detached");
    divergedRepo = path.join(tmp, "diverged");
    publisher = path.join(tmp, "publisher");

    git(tmp, ["init", "--bare", bare]);
    git(bare, ["symbolic-ref", "HEAD", "refs/heads/main"]);

    fs.mkdirSync(publisher);
    git(publisher, ["init"]);
    git(publisher, ["config", "user.email", "test@example.com"]);
    git(publisher, ["config", "user.name", "Test"]);
    fs.writeFileSync(path.join(publisher, "a.txt"), "a");
    git(publisher, ["add", "a.txt"]);
    git(publisher, ["commit", "-m", "init"]);
    git(publisher, ["branch", "-M", "main"]);
    git(publisher, ["remote", "add", "origin", bare]);
    git(publisher, ["push", "-u", "origin", "main"]);

    for (const name of ["clean", "dirty", "detached", "diverged"]) {
      git(tmp, ["clone", bare, path.join(tmp, name)]);
      git(path.join(tmp, name), ["config", "user.email", "test@example.com"]);
      git(path.join(tmp, name), ["config", "user.name", "Test"]);
    }

    fs.writeFileSync(path.join(dirtyRepo, "dirty.txt"), "x");

    const headSha = spawnSync("git", ["rev-parse", "HEAD"], {
      cwd: detachedRepo,
      encoding: "utf8",
      windowsHide: true,
    });
    if (headSha.status !== 0) {
      throw new Error(`rev-parse falhou: ${headSha.stderr}`);
    }
    git(detachedRepo, ["checkout", "--detach", headSha.stdout.trim()]);

    fs.writeFileSync(path.join(divergedRepo, "local.txt"), "local");
    git(divergedRepo, ["add", "local.txt"]);
    git(divergedRepo, ["commit", "-m", "local-only"]);

    fs.writeFileSync(path.join(publisher, "b.txt"), "b");
    git(publisher, ["add", "b.txt"]);
    git(publisher, ["commit", "-m", "remote-ahead"]);
    git(publisher, ["push", "origin", "main"]);
  });

  after(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("pullRepos faz ff-only, pula dirty, erro em detached e em divergência", () => {
    const result = pullRepos({
      repos: ["clean", "dirty", "detached", "diverged"],
      reposRoot: tmp,
    });

    assert.equal(fs.existsSync(path.join(cleanRepo, "b.txt")), true);
    assert.equal(result.okCount, 1);
    assert.equal(result.skippedCount, 1);
    assert.equal(result.errorCount, 2);
    assert.equal(result.exitCode, 1);
  });

  it("pullRepos marca already up to date na segunda chamada", () => {
    const first = pullRepos({
      repos: ["clean"],
      reposRoot: tmp,
    });
    assert.equal(first.okCount, 1);
    assert.equal(first.exitCode, 0);

    const second = pullRepos({
      repos: ["clean"],
      reposRoot: tmp,
    });
    assert.equal(second.okCount, 1);
    assert.equal(second.exitCode, 0);
  });
});
