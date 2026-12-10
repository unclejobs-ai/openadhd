import "./fixture-env.test.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import * as k from "./openadhd.mjs";
import { analyzePatterns, normalizeCommandSig } from "./patterns.mjs";


function repo() {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "open-adhd-pat-")));
  execFileSync("git", ["init", "-q", d]);
  k.init(d, { name: "pat-demo" });
  return d;
}

test("normalizeCommandSig extracts stable command head", () => {
  assert.equal(normalizeCommandSig("NODE_ENV=test npm test core/a.mjs"), "npm test");
  assert.equal(normalizeCommandSig("git status && echo ok"), "git status");
});

test("clean repo emits zero signals and null compassLine", () => {
  const d = repo();
  const p = analyzePatterns(d, { lang: "en" });
  assert.equal(p.signals.length, 0);
  assert.equal(p.compassLine, null);
  assert.equal(p.mode, "focus");
});

test("detects pull_storm (>=3 pulls in 24h)", () => {
  const d = repo();
  k.triage(d, "tool-a", "notnow", "later");
  k.triage(d, "tool-b", "never", "dup");
  k.triage(d, "tool-c", "notnow", "later");
  const p = analyzePatterns(d, { lang: "en" });
  assert.ok(p.signals.some((s) => s.id === "pull_storm"));
  assert.match(p.compassLine || "", /Pattern\(pull_storm\)/);
  assert.equal(p.rhythm.pulls24h, 3);
  assert.equal(p.rhythm.pullToNowRatio, 0);
});

test("detects unclosed_now (overwrites >=2 or age >=24h)", () => {
  const d = repo();
  k.setNow(d, "first");
  k.setNow(d, "second");
  k.setNow(d, "third");
  const p = analyzePatterns(d, { lang: "en" });
  assert.ok(p.signals.some((s) => s.id === "unclosed_now"));

  // Also test >24h open NOW
  const d2 = repo();
  k.setNow(d2, "old task");
  const futureMs = Date.now() + 26 * 3600000;
  const p2 = analyzePatterns(d2, { nowMs: futureMs, lang: "en" });
  assert.ok(p2.signals.some((s) => s.id === "unclosed_now"));
});

test("detects failure_loop (3 consecutive identical command failures) and resets on success", () => {
  const d = repo();
  k.recordToolResult({ tool: "run_command", input: { CommandLine: "npm test a.mjs" }, error: "exit 1", cwd: d });
  k.recordToolResult({ tool: "run_command", input: { CommandLine: "npm test b.mjs" }, error: "exit 1", cwd: d });
  const r3 = k.recordToolResult({ tool: "run_command", input: { CommandLine: "npm test c.mjs" }, error: "exit 1", cwd: d });
  assert.ok(r3.warn);
  const p = analyzePatterns(d, { lang: "en" });
  assert.ok(p.signals.some((s) => s.id === "failure_loop"));
  assert.equal(p.mode, "recover");

  // Success clears the failure streak
  k.recordToolResult({ tool: "run_command", input: { CommandLine: "npm test c.mjs" }, error: "", cwd: d });
  const pAfter = analyzePatterns(d, { lang: "en" });
  assert.ok(!pAfter.signals.some((s) => s.id === "failure_loop"));
});

test("marathon_rot, demo_drought, notnow_graveyard and scope_drift are retired: the conditions that raised them raise nothing", () => {
  const d = repo();
  const s = k.load(d);
  s.stage = "prove";
  s.createdAt = new Date(Date.now() - 10 * 86400000).toISOString();
  fs.writeFileSync(path.join(d, ".openadhd", "state.json"), JSON.stringify(s));
  for (let i = 0; i < 16; i++) k.notNow(d, `idea ${i}`);
  k.betAdd(d, "checkout", ["src/checkout/**"]);
  for (const p of ["a", "b", "c"]) k.evaluateToolCall({ tool: "Write", input: { file_path: path.join(d, `src/other/${p}.ts`) }, cwd: d });
  for (let i = 0; i < 45; i++) k.recordToolResult({ tool: "Bash", input: { command: `echo ${i}` }, error: "", cwd: d, session: "s-marathon" });

  const p = analyzePatterns(d, { lang: "en", session: "s-marathon" });
  assert.deepEqual(p.signals.map((x) => x.id), [], "nothing is raised");
  assert.equal(p.mode, "focus");
  assert.equal(p.compassLine, null);
  assert.equal("dirtyFiles" in p.rhythm, false);
  assert.equal("daysSinceDemo" in p.rhythm, false);
  assert.equal(k.readSession({ root: d, cwd: d, session: "s-marathon" }).toolCallsSinceCommit, undefined, "no counter nobody reads");
  assert.ok(k.compass(d, { lang: "en" }).length < 450);
});
