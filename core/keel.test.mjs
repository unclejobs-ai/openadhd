import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import * as k from "./keel.mjs";

function repo() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "keel-"));
  execFileSync("git", ["init", "-q", d]);
  k.init(d, { name: "demo" });
  return d;
}

test("init and compass", () => {
  const d = repo();
  assert.ok(fs.existsSync(path.join(d, ".keel", "keel.json")));
  assert.match(k.compass(d), /단계 0 정하기/);
  assert.match(k.compass(d), /아직 없음/);
});

test("bet budget is enforced", () => {
  const d = repo();
  k.betAdd(d, "a"); k.betAdd(d, "b"); k.betAdd(d, "c");
  assert.throws(() => k.betAdd(d, "d"), /범위 예산 초과/);
  k.betDone(d, "B1");
  assert.equal(k.betAdd(d, "d"), "B4");
});

test("irreversible commands are blocked until confirmed", () => {
  const d = repo();
  assert.ok(k.evaluateToolCall({ tool: "Bash", input: { command: "rm -rf build" }, cwd: d }).block);
  assert.ok(k.evaluateToolCall({ tool: "Bash", input: { command: "git push --force origin main" }, cwd: d }).block);
  assert.ok(!k.evaluateToolCall({ tool: "Bash", input: { command: "git push --force-with-lease" }, cwd: d }).block);
  assert.ok(!k.evaluateToolCall({ tool: "Bash", input: { command: "rm -rf build # keel:confirmed build/ (3 files)" }, cwd: d }).block);
  assert.ok(!k.evaluateToolCall({ tool: "Bash", input: { command: "ls -la" }, cwd: d }).block);
});

test("heavy command warns, and blocks when a heavy job is live", () => {
  const d = repo();
  const v = k.evaluateToolCall({ tool: "Bash", input: { command: "pnpm build" }, cwd: d });
  assert.ok(v.warn && !v.block);
  const lock = path.join(os.homedir(), ".keel", "heavy.lock");
  const had = fs.existsSync(lock) ? fs.readFileSync(lock) : null;
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, cmd: "ghidra x", at: "now" }));
  try {
    assert.ok(k.evaluateToolCall({ tool: "Bash", input: { command: "xcodebuild -scheme App" }, cwd: d }).block);
  } finally {
    if (had) fs.writeFileSync(lock, had); else fs.unlinkSync(lock);
  }
});

test("scope: writes outside bets warn, ship stage freezes new files", () => {
  const d = repo();
  k.betAdd(d, "checkout", ["src/checkout/**"]);
  assert.ok(!k.evaluateToolCall({ tool: "Write", input: { file_path: path.join(d, "src/checkout/a.ts") }, cwd: d }).warn);
  assert.ok(k.evaluateToolCall({ tool: "Write", input: { file_path: path.join(d, "src/social/feed.ts") }, cwd: d }).warn);
  assert.ok(!k.evaluateToolCall({ tool: "Write", input: { file_path: path.join(d, "docs/notes.md") }, cwd: d }).warn);
  const s = k.load(d); s.stage = "ship"; fs.writeFileSync(path.join(d, ".keel", "keel.json"), JSON.stringify(s));
  assert.ok(k.evaluateToolCall({ tool: "Write", input: { file_path: path.join(d, "src/social/feed.ts") }, cwd: d }).block);
});

test("gate needs evidence and stage next needs a passed gate or a reason", () => {
  const d = repo();
  assert.throws(() => k.gateTick(d, "evidence5", ""), /근거/);
  assert.throws(() => k.stageNext(d), /관문/);
  assert.throws(() => k.stageNext(d, { force: true }), /--why/);
  assert.equal(k.stageNext(d, { force: true, why: "실험" }), "prove");
  const log = fs.readFileSync(path.join(d, ".keel", "decisions.jsonl"), "utf8");
  assert.match(log, /넘긴다/);
});

test("check finds empty payment config, personal paths and private IPs", () => {
  const d = repo();
  fs.mkdirSync(path.join(d, "src"));
  fs.writeFileSync(path.join(d, "src", "PolarConfig.swift"), 'let productId = ""\nlet host = "100.85.105.51"\nlet p = "/Users/alice/x"\n');
  execFileSync("git", ["-C", d, "add", "."]);
  const r = k.check(d);
  const by = Object.fromEntries(r.items.map((i) => [i.id, i.status]));
  assert.equal(by.emptyPayment, "fail");
  assert.equal(by.privateIPs, "warn");
  assert.equal(by.personalPaths, "warn");
  assert.equal(by.ci, "fail");
});

test("hook protocol shapes", () => {
  const d = repo();
  const a = k.hookResponse("UserPromptSubmit", { cwd: d });
  assert.equal(a.hookSpecificOutput.hookEventName, "UserPromptSubmit");
  const b = k.hookResponse("PreToolUse", { cwd: d, tool_name: "Bash", tool_input: { command: "git reset --hard" } });
  assert.equal(b.hookSpecificOutput.permissionDecision, "deny");
  assert.equal(k.hookResponse("PreToolUse", { cwd: d, tool_name: "Bash", tool_input: { command: "ls" } }), null);
});

test("kill switch turns everything off", () => {
  const d = repo();
  fs.writeFileSync(path.join(d, ".keel", "off"), "");
  assert.deepEqual(k.evaluateToolCall({ tool: "Bash", input: { command: "rm -rf /" }, cwd: d }), {});
});