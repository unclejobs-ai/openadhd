import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import * as k from "./openadhd.mjs";

function repo() {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "openadhd-")));
  execFileSync("git", ["init", "-q", d]);
  k.init(d, { name: "demo" });
  return d;
}
const bash = (d, command) => k.evaluateToolCall({ tool: "Bash", input: { command }, cwd: d });

test("init, compass is short and factual", () => {
  const d = repo();
  const c = k.compass(d);
  assert.match(c, /정하기 단계/);
  assert.ok(c.length < 400, "compass should stay small: " + c.length);
});

test("bets: one active, two queued, queue auto-starts", () => {
  const d = repo();
  assert.equal(k.betAdd(d, "a"), "B1");
  k.betAdd(d, "b"); k.betAdd(d, "c");
  assert.throws(() => k.betAdd(d, "d"), /범위 예산 초과/);
  assert.equal(k.betDone(d, "B1"), "B2");
  assert.equal(k.load(d).bets.find((b) => b.id === "B2").status, "active");
});

test("irreversible: blocked, marker must name the target, and only that target", () => {
  const d = repo();
  assert.ok(bash(d, "rm -rf build").block);
  assert.ok(!bash(d, "rm -rf build # openadhd:confirmed build").block);
  assert.ok(bash(d, "rm -rf build; rm -rf dist # openadhd:confirmed build").block, "second target not confirmed");
  assert.ok(bash(d, "git push --force origin main").block);
  assert.ok(!bash(d, "git push --force-with-lease --force-if-includes origin main").block);
  assert.ok(bash(d, "git push origin +main").block);
  assert.ok(bash(d, "git push origin --delete feature").block);
  assert.ok(bash(d, "git push origin :feature").block);
  assert.ok(bash(d, "find build -name '*.o' -delete").block);
  assert.ok(bash(d, "ls | xargs rm").block);
  assert.ok(bash(d, "dd of=/dev/disk2 if=img").block);
  assert.ok(bash(d, "terraform destroy").block);
  assert.ok(!bash(d, "ls -la && git status").block);
});

test("deletes outside the project, of home or root cannot be confirmed", () => {
  const d = repo();
  for (const c of ["rm -rf ~ # openadhd:confirmed ~", "rm -rf / # openadhd:confirmed /", "rm -rf ../other # openadhd:confirmed ../other", `rm -rf ${os.homedir()} # openadhd:confirmed ${os.homedir()}`, "rm -rf $SOMEVAR # openadhd:confirmed $SOMEVAR"]) {
    const v = bash(d, c);
    assert.ok(v.block && /지울 수 없는 대상/.test(v.block), c);
  }
});

test("agents cannot flip the kill switch", () => {
  const d = repo();
  assert.ok(bash(d, "touch .openadhd/off").block);
  assert.ok(bash(d, "export OPENADHD_OFF=1").block);
  assert.ok(k.evaluateToolCall({ tool: "Write", input: { file_path: path.join(d, ".openadhd/off") }, cwd: d }).block);
});

test("patch tools: no command checks on patch text, scope checks on patch paths", () => {
  const d = repo();
  k.betAdd(d, "checkout", ["src/checkout/**"]);
  const patch = "*** Begin Patch\n*** Add File: migrations/001.sql\n+DROP TABLE old;\n*** End Patch";
  const v = k.evaluateToolCall({ tool: "apply_patch", input: { command: patch }, cwd: d });
  assert.ok(!v.block, "patch text must not trip the DROP TABLE rule");
  assert.match(v.warn || "", /범위/);
  const s = k.load(d); s.stage = "ship"; fs.writeFileSync(path.join(d, ".openadhd", "state.json"), JSON.stringify(s));
  assert.ok(k.evaluateToolCall({ tool: "patch", input: { patchText: patch }, cwd: d }).block, "ship freeze applies to patch adds");
  assert.deepEqual(k.patchPaths("[src/a.ts#1a2b]\nfoo").map((x) => x.path), ["src/a.ts"]);
});

test("scope warnings fire once per path", () => {
  const d = repo();
  k.betAdd(d, "checkout", ["src/checkout/**"]);
  const w = () => k.evaluateToolCall({ tool: "Write", input: { file_path: path.join(d, "src/social/feed.ts") }, cwd: d }).warn;
  assert.ok(w());
  assert.ok(!w(), "second warning on the same path is suppressed");
  assert.ok(!k.evaluateToolCall({ tool: "Edit", input: { file_path: path.join(d, "src/checkout/a.ts") }, cwd: d }).warn);
});

test("verdicts: stop and pivot are first-class", () => {
  const d = repo();
  assert.throws(() => k.verdict(d, "stop"), /--why/);
  assert.equal(k.verdict(d, "pivot", "대상이 돈을 안 냄"), "frame");
  assert.equal(k.verdict(d, "stop", "수요 없음"), "stopped");
  assert.throws(() => k.stageNext(d), /멈춤/);
});

test("lessons are written into AGENTS.md in one managed block", () => {
  const d = repo();
  fs.writeFileSync(path.join(d, "AGENTS.md"), "# Rules\n");
  k.lesson(d, "빌드를 두 개 동시에 돌림", "무거운 명령은 openadhd heavy run으로");
  k.lesson(d, "문서 확인 없이 추측", "공식 문서를 먼저 연다");
  const a = fs.readFileSync(path.join(d, "AGENTS.md"), "utf8");
  assert.match(a, /^# Rules/);
  assert.equal((a.match(/openadhd:lessons:start/g) || []).length, 1);
  assert.match(a, /공식 문서를 먼저 연다/);
});

test("gate needs evidence; stage next needs a passed gate or a reason", () => {
  const d = repo();
  assert.throws(() => k.gateTick(d, "commitment", ""), /근거/);
  assert.throws(() => k.stageNext(d), /관문/);
  assert.equal(k.stageNext(d, { force: true, why: "실험" }), "prove");
});

test("check: empty payment, secrets, personal paths, private IPs; tests in code dirs ignored", () => {
  const d = repo();
  fs.mkdirSync(path.join(d, "src"));
  fs.mkdirSync(path.join(d, "__tests__"));
  fs.writeFileSync(path.join(d, "src", "PolarConfig.swift"), 'let productId = ""\nlet host = "100.85.105.51"\nlet p = "/Users/alice/x"\n');
  fs.writeFileSync(path.join(d, "src", "keys.ts"), 'const k = "ghp_' + "a".repeat(36) + '"\n');
  fs.writeFileSync(path.join(d, "__tests__", "x.test.ts"), 'const productId = ""\n');
  execFileSync("git", ["-C", d, "add", "."]);
  const by = Object.fromEntries(k.check(d).items.map((i) => [i.id, i]));
  assert.equal(by.emptyPayment.status, "fail");
  assert.doesNotMatch(by.emptyPayment.detail, /__tests__/);
  assert.equal(by.secrets.status, "fail");
  assert.doesNotMatch(by.secrets.detail, /aaaa/, "never print secret values");
  assert.equal(by.privateIPs.status, "warn");
  assert.equal(by.personalPaths.status, "warn");
  assert.equal(by.ci.status, "fail");
});

test("hook protocol: compass only at start and on change; deny shape", () => {
  const d = repo();
  assert.ok(k.hookResponse("SessionStart", { cwd: d }));
  assert.equal(k.hookResponse("UserPromptSubmit", { cwd: d }), null, "unchanged state is not re-injected");
  k.notNow(d, "x");
  const s = k.load(d); s.nonGoals.push("n"); fs.writeFileSync(path.join(d, ".openadhd", "state.json"), JSON.stringify(s));
  assert.ok(k.hookResponse("UserPromptSubmit", { cwd: d }), "changed state is injected");
  const b = k.hookResponse("PreToolUse", { cwd: d, tool_name: "Bash", tool_input: { command: "git reset --hard" } });
  assert.equal(b.hookSpecificOutput.permissionDecision, "deny");
});

test("read-only mentions are not heavy; the openadhd wrapper is allowed", () => {
  const d = repo();
  assert.deepEqual(bash(d, "pgrep -fl ghidra | head"), {});
  assert.deepEqual(bash(d, "ps aux | grep xcodebuild"), {});
  assert.ok(!bash(d, "openadhd heavy run -- pnpm build").block);
});

test("heavy lock is atomic and detects stale owners", () => {
  const dir = path.join(os.homedir(), ".openadhd", "heavy.lock.d");
  if (fs.existsSync(dir)) return; // a real heavy job is running; don't touch it
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "owner.json"), JSON.stringify({ pid: 999999, start: "never", cmd: "x" }));
  assert.equal(k.liveHeavy(), null, "dead owner is cleared");
  assert.ok(!fs.existsSync(dir));
});

test("kill switch (set by a human) turns everything off", () => {
  const d = repo();
  fs.writeFileSync(path.join(d, ".openadhd", "off"), "");
  assert.deepEqual(bash(d, "rm -rf build"), {});
});
test("NOW / NOT NOW / NEVER: one thing held, one verdict per pull, NOT NOW is listed", () => {
  const d = repo();
  k.setNow(d, "결제 연동 끝내기");
  assert.equal(k.nowThing(d), "결제 연동 끝내기");
  assert.match(k.compass(d), /NOW: 결제 연동 끝내기/);
  assert.throws(() => k.triage(d, "새 터미널 앱", "maybe"), /판정은 하나/);
  k.triage(d, "새 터미널 앱", "notnow", "1단계 증거 없음");
  assert.match(fs.readFileSync(path.join(d, ".openadhd", "notnow.md"), "utf8"), /새 터미널 앱/);
  k.triage(d, "다른 걸로 바꾸기", "now", "더 급함");
  assert.equal(k.nowThing(d), "다른 걸로 바꾸기");
  k.setNow(d, "결제 연동 끝내기");
  k.closeNow(d, true, "결제 테스트 1건");
  const row = fs.readFileSync(path.join(d, ".openadhd", "now.jsonl"), "utf8");
  assert.match(row, /"did":true/);
});

test("pull detection on prompts and install commands", () => {
  const d = repo();
  assert.ok(k.looksLikePull("이거 해볼까? https://github.com/x/y"));
  assert.ok(k.looksLikePull("잠깐, 이 앱 끌린다"));
  assert.ok(!k.looksLikePull("결제 버그 고쳐줘"));
  k.hookResponse("SessionStart", { cwd: d });
  const r = k.hookResponse("UserPromptSubmit", { cwd: d, prompt: "이거 도입할까? https://example.com/tool" });
  assert.match(r.hookSpecificOutput.additionalContext, /끌린 것/);
  const v = k.evaluateToolCall({ tool: "Bash", input: { command: "brew install --cask fancy-terminal" }, cwd: d });
  assert.match(v.warn || "", /triage/);
});
