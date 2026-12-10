// One session speaks one language: with OPENADHD_LANG=ko every option-B line (thread, last thread, pull, park, drop,
// recall, close question, week, Monday line, folded commands) is Korean, for the person and for the model.
import "./fixture-env.test.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as k from "./openadhd.mjs";

const CLI = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), "core", "openadhd.mjs");
const HANGUL = /[가-힣]/;
// English wording of the option-B lines; none of it may appear in a Korean session.
const ENGLISH = /last thread here|close the thread|you dropped|park this instead|thread for this session|last week here|Parked:|Kept for next time|Dropped:|Nothing parked|was dropped in this repo|was just asked|open-adhd week ·|parked over|is switched off|was removed/;
const DAY = 86400000;
const home = (f) => path.join(os.homedir(), ".openadhd", f);
function plainRepo() {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "open-adhd-lang-")));
  execFileSync("git", ["init", "-q", d]);
  return d;
}
const cli = (d, args, session = "") => {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: d, env: { ...process.env, OPENADHD_LANG: "ko", ...(session ? { CLAUDE_CODE_SESSION_ID: session } : {}) }, encoding: "utf8" });
  return (r.stdout + r.stderr).trim();
};
const user = (r) => r?.systemMessage || "";
const model = (r) => r?.hookSpecificOutput?.additionalContext || "";

test("a Korean session: every option-B line the person or the model gets is Korean", (t) => {
  const prev = process.env.OPENADHD_LANG;
  process.env.OPENADHD_LANG = "ko";
  t.after(() => { if (prev === undefined) delete process.env.OPENADHD_LANG; else process.env.OPENADHD_LANG = prev; });
  const d = plainRepo();
  const seen = [];
  const check = (name, text) => { seen.push(`${name}: ${text}`); assert.match(text, HANGUL, name); assert.doesNotMatch(text, ENGLISH, name); };
  // An earlier session's open thread, a parked idea closed last week, a dropped idea: the Monday line and last-thread line.
  const lastWeek = new Date(k.weekStartAt(Date.now()) - DAY).toISOString();
  fs.mkdirSync(path.dirname(home("x")), { recursive: true });
  const rows = (f, list) => fs.appendFileSync(home(f), list.map((r) => JSON.stringify(r)).join("\n") + "\n");
  rows("threads.jsonl", [{ op: "open", id: "old1", repo: d, session: "s-old", text: "로그인 오류 고치기", source: "auto", ev: "ev1", at: new Date(Date.now() - DAY).toISOString() }, { op: "end", id: "old1", repo: d, at: new Date(Date.now() - DAY).toISOString() }]);
  rows("parked.jsonl", [{ op: "park", id: "pk1", repo: d, session: "", text: "Storybook", source: "cli", ev: "pev1", at: lastWeek }]);
  const start = k.hookResponse("SessionStart", { cwd: d, session_id: "s-1", source: "startup" });
  check("last thread (person)", user(start));
  check("last thread (model)", model(start));
  const first = k.hookResponse("UserPromptSubmit", { cwd: d, session_id: "s-1", prompt: "결제 화면의 세금 계산을 고쳐 줘" });
  check("thread set (model)", model(first));
  check("monday line (person)", user(first));
  const pull = k.hookResponse("UserPromptSubmit", { cwd: d, session_id: "s-1", prompt: "should we try Storybook for the components?" });
  check("pull (person)", user(pull));
  check("park (cli)", cli(d, ["park", "Storybook 붙이기"], "s-1"));
  check("parked list", cli(d, ["parked"]));
  check("drop (cli)", cli(d, ["drop", "redis", "--why", "sqlite면 충분"], "s-1"));
  const recall = k.hookResponse("UserPromptSubmit", { cwd: d, session_id: "s-1", prompt: "add a redis cache for the settings" });
  check("recall (person)", user(recall));
  check("recall (model)", model(recall));
  k.hookResponse("PostToolUse", { cwd: d, session_id: "s-1", tool_name: "Bash", tool_input: { command: "git commit -m x" }, tool_response: { stdout: "ok" } });
  check("close question", user(k.hookResponse("Stop", { cwd: d, session_id: "s-1" })));
  check("close note (model)", model(k.hookResponse("UserPromptSubmit", { cwd: d, session_id: "s-1", prompt: "다음에 계속" })));
  check("keep (cli)", cli(d, ["keep"], "s-1"));
  check("week", cli(d, ["week"]));
  check("folded command", cli(d, ["verdict"]));
  check("removed command", cli(d, ["gate"]));
  assert.ok(seen.length >= 14, seen.join("\n"));
  if (process.env.LANG_TEST_PRINT) fs.writeFileSync(process.env.LANG_TEST_PRINT, seen.join("\n") + "\n");
});
