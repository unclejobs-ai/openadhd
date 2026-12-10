// Close-ask (slice 6): when a turn of an attended session ends, its thread is offered for closing once, only after a
// commit in that session. Driven only through the hook entry points, the registered hook command, the pi adapter and
// the CLI, so every test here also runs against the code before this slice. Store assertions read ~/.openadhd.
import "./fixture-env.test.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as k from "./openadhd.mjs";

process.env.OPENADHD_LANG = "en";
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLI = path.join(REPO_ROOT, "core", "openadhd.mjs");
const ADAPTER = path.join(REPO_ROOT, "adapters", "pi", "openadhd.ts");
const TS = { skip: !process.features?.typescript && "needs Node type stripping" };
const threadCases = JSON.parse(fs.readFileSync(new URL("./thread-cases.json", import.meta.url), "utf8"));

function plainRepo() {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "open-adhd-close-")));
  execFileSync("git", ["init", "-q", d]);
  return d;
}
const readRows = (file) => { try { return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
const home = (f) => path.join(os.homedir(), ".openadhd", f);
const threadRows = (d) => readRows(home("threads.jsonl")).filter((r) => r.repo === d);
const eventRows = (d) => readRows(home("events.jsonl")).filter((r) => r.repo === d);
const asks = (d) => eventRows(d).filter((e) => e.rule === "close-ask");
const askOutcomes = (d) => eventRows(d).filter((e) => e.rule === "outcome" && e.fired === "close-ask").map((e) => e.outcome);
const hook = (event, d, session, extra = {}) => k.hookResponse(event, { cwd: d, ...(session ? { session_id: session } : {}), ...extra });
const say = (d, session, prompt) => hook("UserPromptSubmit", d, session, { prompt });
// The documented Stop input (code.claude.com/docs/en/hooks, "Stop input"), with nothing in flight.
const stop = (d, session, extra = {}) => hook("Stop", d, session, { hook_event_name: "Stop", permission_mode: "default", stop_hook_active: false, last_assistant_message: "Done.", background_tasks: [], session_crons: [], ...extra });
const commit = (d, session, failed = false) => hook(failed ? "PostToolUseFailure" : "PostToolUse", d, session, { tool_name: "Bash", tool_input: { command: 'git commit -m "fix"' }, ...(failed ? { error: "nothing to commit" } : { tool_response: { stdout: "[main 1a2b3c4] fix" } }) });
const ctx = (r) => r?.hookSpecificOutput?.additionalContext || "";
const ASK = (text) => `open-adhd · close the thread "${text}"? reply: done <artifact> · not done · drop · keep for next time`;
function cli(d, args, session = "", env = {}) {
  const e = { ...process.env, OPENADHD_LANG: "en", ...env };
  if (session) e.CLAUDE_CODE_SESSION_ID = session;
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: d, env: e, encoding: "utf8" });
  return { code: r.status, out: (r.stdout + r.stderr).trim() };
}
/** Set process env keys for one test. */
function setEnv(t, vars) {
  const prev = Object.fromEntries(Object.keys(vars).map((key) => [key, process.env[key]]));
  Object.assign(process.env, vars);
  t.after(() => { for (const [key, v] of Object.entries(prev)) if (v === undefined) delete process.env[key]; else process.env[key] = v; });
}

test("Claude Code: one close-ask per thread, only after a commit; 5 stops give 1 line; the next prompt tells the model; the answer is the outcome", () => {
  const d = plainRepo();
  assert.match(ctx(say(d, "s-1", "Fix the login redirect loop on Safari")), /thread for this session: Fix the login redirect loop on Safari/);
  assert.equal(stop(d, "s-1"), null, "nothing done yet: no question");
  commit(d, "s-1", true);
  assert.equal(stop(d, "s-1"), null, "a failed commit is not something done");

  commit(d, "s-1");
  const replies = [1, 2, 3, 4, 5].map(() => stop(d, "s-1"));
  assert.deepEqual(replies.filter(Boolean), [{ systemMessage: ASK("Fix the login redirect loop on Safari") }], "one line to the person, never a block or model context");
  assert.equal(replies.filter((r) => r === null).length, 4);
  commit(d, "s-1");
  assert.equal(stop(d, "s-1"), null, "a later commit does not ask again");
  const id = threadRows(d).find((r) => r.op === "open").id;
  assert.equal(threadRows(d).filter((r) => r.op === "ask" && r.id === id).length, 1);

  // Harness text arriving first (a notification, a hand-back, a slash-command echo) does not use up the model's line.
  for (const harness of threadCases.noThread.slice(5, 8)) assert.ok(!ctx(say(d, "s-1", harness)).includes("close the thread"), harness.slice(0, 40));
  // The person's answer comes as the next typed prompt; the model is told once how to record it.
  const answer = ctx(say(d, "s-1", "done, the redirect fix is merged")).split("\n");
  assert.deepEqual(answer.filter((l) => l.includes("close the thread")), [`open-adhd · the user was just asked to close the thread "Fix the login redirect loop on Safari" · if this prompt answers it, run one: open-adhd done "<artifact>" --thread ${id} · open-adhd not --thread ${id} · open-adhd drop --thread ${id} · open-adhd keep --thread ${id}`]);
  assert.equal(ctx(say(d, "s-1", "thanks")), "", "said once");
  const done = cli(d, ["done", "--thread", id, "PR 18"], "s-1");
  assert.equal(done.code, 0, done.out);
  hook("SessionEnd", d, "s-1", { reason: "prompt_input_exit" });

  assert.equal(asks(d).length, 1);
  assert.equal(asks(d)[0].thread, id);
  assert.deepEqual(eventRows(d).filter((e) => e.rule === "outcome" && e.of === asks(d)[0].id).map((e) => e.outcome), ["done"], "one outcome, not also unanswered at the end");
  assert.ok(!/Safari|redirect/.test(JSON.stringify(eventRows(d))), "no thread text in the records");
  const stats = JSON.parse(cli(d, ["stats", "--json"]).out);
  assert.equal(stats.outcomes["close-ask → done"], 1);
  assert.ok(!fs.existsSync(path.join(d, ".openadhd")), "nothing is written into the repo");
});

test("no question for headless runs, sub-agents, briefed sessions, closed threads or paused sessions, and none of them spends the ask", (t) => {
  const d = plainRepo();
  say(d, "s-1", "Add a dark mode toggle to settings");
  commit(d, "s-1");
  // Measured in hook processes: claude -p gives CLAUDE_CODE_ENTRYPOINT=sdk-cli and CLAUDE_CODE_SESSION_ATTENDED=0.
  for (const env of [{ CLAUDE_CODE_SESSION_ATTENDED: "0" }, { CLAUDE_CODE_ENTRYPOINT: "sdk-cli", CLAUDE_CODE_SESSION_ATTENDED: "0" }]) {
    const prev = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
    Object.assign(process.env, env);
    try { assert.equal(stop(d, "s-1"), null, JSON.stringify(env)); } finally { for (const [key, v] of Object.entries(prev)) if (v === undefined) delete process.env[key]; else process.env[key] = v; }
  }
  assert.equal(stop(d, "s-1", { stop_hook_active: true }), null, "a stop another hook continued");
  assert.equal(stop(d, "s-1", { background_tasks: [{ id: "t1", type: "subagent", status: "running", description: "review" }] }), null, "background work still running");
  assert.equal(stop(d, "s-1", { session_crons: [{ id: "c1", schedule: "*/5 * * * *", recurring: true, prompt: "check" }] }), null, "a wakeup is due");
  assert.equal(stop(d, "s-1", { agent_id: "a-1", agent_type: "Explore" }), null, "a sub-agent");
  assert.equal(stop(d, ""), null, "no session id");
  assert.equal(asks(d).length, 0, "nothing was asked so far");
  // A terminal UI started from an SDK session's shell keeps the inherited entrypoint but is marked attended (measured).
  setEnv(t, { CLAUDE_CODE_ENTRYPOINT: "sdk-cli", CLAUDE_CODE_SESSION_ATTENDED: "1" });
  assert.deepEqual(stop(d, "s-1"), { systemMessage: ASK("Add a dark mode toggle to settings") }, "the attended stop still asks");

  // A session whose first prompt is a brief has no thread, so a commit there gives no question.
  for (const [i, brief] of threadCases.noThread.slice(0, 3).entries()) {
    say(d, `b-${i}`, brief);
    commit(d, `b-${i}`);
    assert.equal(stop(d, `b-${i}`), null, `briefed session ${i}`);
  }
  // A thread already closed is not asked about.
  say(d, "s-2", "Write the release notes for 1.2");
  commit(d, "s-2");
  assert.equal(cli(d, ["done", "release notes posted"], "s-2").code, 0);
  assert.equal(stop(d, "s-2"), null);
  assert.equal(asks(d).length, 1);
});

test("outcomes: kept, unanswered, dropped, replaced, one per ask; an unanswered or kept thread is next session's last thread, never its own", () => {
  const d = plainRepo();
  const ask = (session, text) => {
    say(d, session, text);
    commit(d, session);
    assert.deepEqual(stop(d, session), { systemMessage: ASK(text) });
    return threadRows(d).findLast((r) => r.op === "open" && r.session === session).id;
  };
  // kept
  ask("s-k", "Migrate the settings page to the new form kit");
  // A --thread with no id, or a switched-off open-adhd, keeps nothing and does not report success.
  assert.notEqual(cli(d, ["keep", "--thread", "--json"], "s-k").code, 0);
  const off = cli(d, ["keep"], "s-k", { OPENADHD_OFF: "1" });
  assert.notEqual(off.code, 0, off.out);
  assert.equal(threadRows(d).filter((r) => r.op === "keep").length, 0);
  const kept = cli(d, ["keep"], "s-k");
  assert.equal(kept.out, "Kept for next time: Migrate the settings page to the new form kit · it is shown at the next session start");
  hook("SessionEnd", d, "s-k", { reason: "prompt_input_exit" });
  assert.deepEqual(askOutcomes(d), ["kept"]);
  const next = hook("SessionStart", d, "s-n", { source: "startup" });
  assert.equal(next.systemMessage, "open-adhd · last thread here (today): Migrate the settings page to the new form kit · continue, done, or drop?");
  assert.match(cli(d, ["now"], "s-n").out, /^open-adhd · last thread here \(today\): Migrate the settings page/, "not presented as the new session's own thread");

  // unanswered at session end; a resume and a later close do not ask again or add a second outcome
  const u = ask("s-u", "Cache the avatar images on the CDN");
  hook("SessionEnd", d, "s-u", { reason: "other" });
  assert.deepEqual(askOutcomes(d), ["kept", "unanswered"]);
  hook("SessionStart", d, "s-u", { source: "resume" });
  say(d, "s-u", "also add a cache header test");
  commit(d, "s-u");
  assert.equal(stop(d, "s-u"), null, "asked once per thread, across a resume");
  assert.equal(cli(d, ["done", "--thread", u, "CDN cache on"], "s-u").code, 0);
  assert.deepEqual(askOutcomes(d), ["kept", "unanswered"]);
  assert.ok(eventRows(d).some((e) => e.rule === "outcome" && e.fired === "thread-set" && e.thread === u && e.outcome === "done"), "the thread itself is closed done");

  // dropped and replaced
  const dr = ask("s-d", "Try a websocket push for notifications");
  assert.equal(cli(d, ["drop", "--thread", dr], "s-d").code, 0);
  ask("s-r", "Rename the billing module");
  assert.equal(cli(d, ["now", "Split the billing module instead"], "s-r").code, 0);
  assert.deepEqual(askOutcomes(d), ["kept", "unanswered", "dropped", "replaced"]);
  assert.equal(asks(d).length, 4);
});

test("the repeated Stop reminders are gone: an initialized repo with no north star, NOW or demo gets nothing at five stops", () => {
  const d = plainRepo();
  k.init(d, { name: "demo" });
  hook("SessionStart", d, "s-1", { source: "startup" });
  for (let i = 0; i < 5; i++) assert.equal(stop(d, "s-1"), null);
  k.hookResponseAgy("SessionStart", { cwd: d, conversationId: "c-1", source: "startup" });
  for (let i = 0; i < 3; i++) assert.deepEqual(k.hookResponseAgy("Stop", { cwd: d, conversationId: "c-1" }), {});
  assert.deepEqual(k.hookResponseAgy("PreInvocation", { cwd: d, conversationId: "c-1", invocationNum: 2 }), {}, "no stop reminder queued for Antigravity");
  // With a thread and a commit, the close-ask is the one Stop line.
  say(d, "s-1", "Ship the onboarding checklist");
  commit(d, "s-1");
  assert.deepEqual([1, 2, 3, 4, 5].map(() => stop(d, "s-1")).filter(Boolean), [{ systemMessage: ASK("Ship the onboarding checklist") }]);
});

test("the Stop hook as hooks/hooks.json registers it: the documented interactive payload gives the question once, not twice; a headless run none", () => {
  const reg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "hooks", "hooks.json"), "utf8")).hooks;
  const command = (event) => reg[event][0].hooks[0].command.replaceAll("${CLAUDE_PLUGIN_ROOT}", REPO_ROOT);
  const run = (event, payload, env) => {
    const r = spawnSync("sh", ["-c", command(event)], { input: JSON.stringify({ hook_event_name: event, ...payload }), env: { ...process.env, OPENADHD_LANG: "en", ...env }, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  for (const [env, expected] of [[{ CLAUDE_CODE_ENTRYPOINT: "cli", CLAUDE_CODE_SESSION_ATTENDED: "1" }, 1], [{ CLAUDE_CODE_ENTRYPOINT: "sdk-cli", CLAUDE_CODE_SESSION_ATTENDED: "0" }, 0]]) {
    const d = plainRepo();
    const base = { session_id: `reg-${expected}`, transcript_path: path.join(d, "t.jsonl"), cwd: d, permission_mode: "default" };
    run("UserPromptSubmit", { ...base, prompt: "Fix the flaky upload test" }, env);
    run("PostToolUse", { ...base, tool_name: "Bash", tool_input: { command: 'git commit -m "fix"' }, tool_response: { stdout: "ok" } }, env);
    const outs = [1, 2].map(() => run("Stop", { ...base, stop_hook_active: false, last_assistant_message: "Fixed.", background_tasks: [], session_crons: [] }, env));
    const said = outs.filter(Boolean).map((o) => JSON.parse(o));
    assert.deepEqual(said, expected ? [{ systemMessage: ASK("Fix the flaky upload test") }] : [], JSON.stringify(env));
    assert.equal(asks(d).length, expected);
  }
});

/** One pi process: a fresh adapter instance whose handlers this fake host keeps, run with the repo as cwd. */
async function piProcess(t, d) {
  const prev = process.cwd();
  process.chdir(d);
  t.after(() => process.chdir(prev));
  const { default: openadhd } = await import(ADAPTER);
  const h = {};
  openadhd({ on: (name, fn) => { h[name] = fn; } });
  const shown = [];
  const ctxOf = (session, hasUI = true) => ({ sessionManager: { getSessionId: () => session, getEntries: () => [] }, hasUI, ui: { notify: (text) => shown.push(text) } });
  const prompt = (session, text) => {
    h.input({ text, source: "interactive" }, ctxOf(session));
    return h.before_agent_start({ messageType: "user", prompt: text, systemPromptOptions: { sections: {} } }, ctxOf(session))?.message?.content || "";
  };
  const ran = (session, command, isError = false) => h.tool_result({ toolName: "bash", input: { command }, content: [{ type: "text", text: isError ? "error" : "ok" }], isError }, ctxOf(session));
  const settled = (session, { hasUI = true, aborted = false } = {}) => {
    const n = shown.length;
    assert.equal(h.agent_settled({ aborted }, ctxOf(session, hasUI)), undefined, "notification only: nothing returned");
    return shown.slice(n);
  };
  const end = (session) => h.session_shutdown({ reason: "quit" }, ctxOf(session));
  return { prompt, ran, settled, end };
}

test("pi: agent_settled gives the same close-ask once to the person, only with a UI and a commit; the next run's message tells the model", TS, async (t) => {
  const d = plainRepo();
  const pi = await piProcess(t, d);
  pi.prompt("p-1", "Fix the login redirect loop on Safari");
  assert.deepEqual(pi.settled("p-1"), [], "nothing done yet");
  pi.ran("p-1", 'git commit -m "fix"');
  assert.deepEqual(pi.settled("p-1", { aborted: true }), [], "an aborted run");
  assert.deepEqual(pi.settled("p-1", { hasUI: false }), [], "print or json mode: no person");
  assert.deepEqual([1, 2, 3, 4, 5].flatMap(() => pi.settled("p-1")), [ASK("Fix the login redirect loop on Safari")]);
  const id = threadRows(d).find((r) => r.op === "open").id;
  const lines = pi.prompt("p-1", "keep it for tomorrow").split("\n").filter((l) => l.includes("close the thread"));
  assert.equal(lines.length, 1);
  assert.match(lines[0], new RegExp(`^open-adhd · the user was just asked to close the thread "Fix the login redirect loop on Safari" · .*open-adhd keep --thread ${id}$`));
  assert.equal(pi.prompt("p-1", "ok"), "", "said once");
  assert.equal(cli(d, ["keep"], "", { PI_SESSION_ID: "p-1" }).code, 0);
  pi.end("p-1");
  assert.deepEqual(askOutcomes(d), ["kept"]);

  // pi -p (no UI): never asked, so its end records nothing for a close-ask.
  pi.prompt("p-2", "Add a dark mode toggle");
  pi.ran("p-2", 'git commit -m "toggle"');
  assert.deepEqual(pi.settled("p-2", { hasUI: false }), []);
  pi.end("p-2");
  // A UI session that ends with the question unanswered.
  pi.prompt("p-3", "Write the release notes");
  pi.ran("p-3", 'git commit -m "notes"');
  assert.deepEqual(pi.settled("p-3"), [ASK("Write the release notes")]);
  pi.end("p-3");
  assert.deepEqual(askOutcomes(d), ["kept", "unanswered"]);
  assert.equal(asks(d).length, 2);
});

test("the close-ask quotes the thread as a short clause: first sentence, at most 48 characters, cut at a word with an ellipsis", () => {
  const cases = [
    ["Add a multiply(a, b) function to calc.py. Then spawn one general-purpose sub-agent with exactly this brief and nothing else", "Add a multiply(a, b) function to calc.py…"],
    ["Fix the login redirect loop on Safari", "Fix the login redirect loop on Safari"],
    ["Fix the login redirect loop on Safari.", "Fix the login redirect loop on Safari"],
    ["Make the settings page load faster by moving the avatar upload behind a lazy boundary and caching it", "Make the settings page load faster by moving…"],
    ["Refactor the billing module — it has three copies of the tax code", "Refactor the billing module…"],
    ["결제 모듈의 세금 계산을 하나로 합치고 테스트를 붙이자", "결제 모듈의 세금 계산을 하나로 합치고 테스트를 붙이자"],
    ["결제모듈의세금계산을".repeat(6), "결제모듈의세금계산을".repeat(4) + "결제모듈의세금" + "…"],
  ];
  for (const [text, want] of cases) {
    const got = k.glanceLine(text);
    assert.equal(got, want, text);
    assert.ok(Array.from(got).length <= 48);
  }
});
