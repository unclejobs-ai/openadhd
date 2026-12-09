// Parked / Dropped (slice 5): driven only through the hook entry points, the CLI and evaluateToolCall (the pi
// tool_result path), so every test here also runs against the code before this slice. Store assertions read
// ~/.openadhd/parked.jsonl and dropped.jsonl directly.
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
const cases = JSON.parse(fs.readFileSync(new URL("./parked-cases.json", import.meta.url), "utf8"));

function plainRepo() {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "open-adhd-parked-")));
  execFileSync("git", ["init", "-q", d]);
  return d;
}
const readRows = (file) => { try { return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
const home = (f) => path.join(os.homedir(), ".openadhd", f);
const parkedRows = (d) => readRows(home("parked.jsonl")).filter((r) => r.repo === d);
const droppedRows = (d) => readRows(home("dropped.jsonl")).filter((r) => r.repo === d);
const eventRows = (d) => readRows(home("events.jsonl")).filter((r) => r.repo === d);
const outcomesOf = (d, ev) => eventRows(d).filter((e) => e.rule === "outcome" && e.of === ev).map((e) => e.outcome);
const hook = (event, d, session, extra = {}) => k.hookResponse(event, { cwd: d, ...(session ? { session_id: session } : {}), ...extra });
const say = (d, session, prompt, extra = {}) => hook("UserPromptSubmit", d, session, { prompt, ...extra });
const ran = (d, session, command) => hook("PostToolUse", d, session, { tool_name: "Bash", tool_input: { command }, tool_response: { stdout: "ok" } });
const ctx = (r) => r?.hookSpecificOutput?.additionalContext || "";
function cli(d, args, session = "") {
  const env = { ...process.env, OPENADHD_LANG: "en" };
  if (session) env.CLAUDE_CODE_SESSION_ID = session;
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: d, env, encoding: "utf8" });
  return { code: r.status, out: (r.stdout + r.stderr).trim() };
}

test("park end to end in a repo with no init: pull note offers park → park → parked lists it → now <id> resumes it", () => {
  const d = plainRepo();
  say(d, "s-1", "Fix the login redirect loop on Safari");
  const r = say(d, "s-1", "should we try the new bun test runner?");
  assert.equal(r.systemMessage, 'open-adhd · thread: Fix the login redirect loop on Safari · park this instead? open-adhd park "<idea>"');
  assert.match(ctx(r), /offer to park it: open-adhd park "<idea>"/);
  say(d, "s-9", "Rename the settings tab.");
  assert.match(ctx(say(d, "s-9", "should we try a new icon set?")), /NOW: Rename the settings tab\. If/, "no doubled period");
  const pull = eventRows(d).find((e) => e.rule === "pull-prompt");

  // The person answers; the park command runs after that answer and still counts for the note.
  assert.equal(say(d, "s-1", "yes, park it"), null);
  const park = cli(d, ["park", "try the new bun test runner"], "s-1");
  assert.equal(park.code, 0, park.out);
  assert.equal(park.out, "Parked: try the new bun test runner · back to: Fix the login redirect loop on Safari");
  ran(d, "s-1", 'open-adhd park "try the new bun test runner"');
  assert.deepEqual(outcomesOf(d, pull.id), ["parked"]);
  assert.ok(!fs.existsSync(path.join(d, ".openadhd")), "nothing is written into the repo");

  const [row] = parkedRows(d);
  assert.deepEqual([row.op, row.text, row.session, row.source], ["park", "try the new bun test runner", "s-1", "cli"]);
  const list = cli(d, ["parked"]);
  assert.equal(list.out, `${row.id} · today · try the new bun test runner\n1 parked · resume: open-adhd now <id> · drop: open-adhd drop <id> --why "<reason>"`);

  // Setting it as the thread (by id) resumes it: the park row gets its outcome and leaves the list.
  const now = cli(d, ["now", row.id]);
  assert.equal(now.code, 0, now.out);
  assert.match(now.out, /^NOW: try the new bun test runner\./);
  assert.deepEqual(parkedRows(d).filter((x) => x.op === "close").map((x) => [x.id, x.how]), [[row.id, "resumed"]]);
  const fired = eventRows(d).find((e) => e.rule === "park");
  assert.deepEqual(outcomesOf(d, fired.id), ["resumed"]);
  assert.equal(cli(d, ["parked"]).out, "Nothing parked here.");
  assert.ok(!/bun|Safari/.test(JSON.stringify(eventRows(d))), "no idea or thread text in the records");
  const stats = JSON.parse(cli(d, ["stats", "--json"]).out);
  assert.equal(stats.outcomes["pull-prompt → parked"], 1);
  assert.equal(stats.outcomes["park → resumed"], 1);
});

test("a dropped idea is remembered: a later prompt or install naming it says so, once per session", () => {
  const d = plainRepo();
  const drop = cli(d, ["drop", "redis", "--why", "sqlite is enough for one user"]);
  assert.equal(drop.code, 0, drop.out);
  assert.equal(drop.out, "Dropped: redis · open-adhd will say so if it comes up again");
  assert.deepEqual(droppedRows(d).map((r) => [r.op, r.text, r.why, r.source]), [["drop", "redis", "sqlite is enough for one user", "cli"]]);

  const r = say(d, "s-1", "should we try Redis for the session cache?");
  assert.equal(r.systemMessage, "open-adhd · you dropped redis here today: sqlite is enough for one user");
  assert.match(ctx(r), /^open-adhd · thread for this session: .*\nopen-adhd · redis was dropped in this repo today \(why: sqlite is enough for one user\) · tell the user in one line before acting on it/);
  assert.equal(say(d, "s-1", "redis로 캐시 넣어줘"), null, "told once per session");
  // Six hours on, the same session (or a host with no session id, which shares one file per repo) is told again.
  const ses = path.join(home("sessions"), "s-s-1.json");
  const j = JSON.parse(fs.readFileSync(ses, "utf8"));
  j.recalled = Object.fromEntries(Object.keys(j.recalled).map((key) => [key, Date.now() - 7 * 3600000]));
  fs.writeFileSync(ses, JSON.stringify(j));
  assert.ok(say(d, "s-1", "redis로 캐시 넣어줘").systemMessage, "told again after 6 hours");
  assert.ok(say(d, "s-2", "redis로 캐시 넣어줘").systemMessage, "another session is told too");

  // Install: the PostToolUse note (Claude Code) and the evaluateToolCall warning the pi tool_result path appends.
  const inst = ran(d, "s-3", "brew install redis");
  assert.match(ctx(inst), /^open-adhd · redis was dropped in this repo today/);
  const pi = k.evaluateToolCall({ tool: "bash", input: { command: "brew install redis" }, cwd: d, session: "s-4" });
  assert.match(pi.warn, /^open-adhd · redis was dropped in this repo today/);
  assert.equal(k.evaluateToolCall({ tool: "bash", input: { command: "brew install redis" }, cwd: d, session: "s-4", blocksOnly: true }).block, undefined, "never a block");

  // Records: one fired row per recall, settled like a pull note; no idea text.
  const recalls = eventRows(d).filter((e) => e.rule === "drop-recall");
  assert.deepEqual(recalls.map((e) => [e.session, e.where]), [["s-1", "prompt"], ["s-1", "prompt"], ["s-2", "prompt"], ["s-3", "install"], ["s-4", "install"]]);
  say(d, "s-1", "ok");
  say(d, "s-1", "next");
  assert.deepEqual(outcomesOf(d, recalls[0].id), ["ignored"]);
  say(d, "s-2", "fine, park that");
  ran(d, "s-2", 'open-adhd park "redis cache"');
  assert.deepEqual(outcomesOf(d, recalls[2].id), ["parked"]);
  assert.ok(!/redis|sqlite/i.test(JSON.stringify(eventRows(d))), "no idea or reason text in the records");
});

test("dropped recall corpus: typed requests naming a dropped idea are recalled; briefs, agents, harness text and quotes are not, and no hook writes a store row", () => {
  const d = plainRepo();
  for (const name of cases.dropped) assert.equal(cli(d, ["drop", name, "--why", "decided against"]).code, 0);
  const before = [parkedRows(d).length, droppedRows(d).length];
  let n = 0;
  for (const [prompt, name] of cases.recall) {
    const s = `r-${n++}`;
    say(d, s, "Fix the login redirect loop on Safari");
    const r = say(d, s, prompt);
    assert.equal(r?.systemMessage, `open-adhd · you dropped ${name} here today: decided against`, prompt);
  }
  for (const prompt of cases.noRecallTyped) {
    const s = `t-${n++}`;
    say(d, s, "Fix the login redirect loop on Safari");
    assert.doesNotMatch(JSON.stringify(say(d, s, prompt)), /dropped/, prompt);
  }
  for (const prompt of cases.noRecall) {
    const s = `n-${n++}`;
    say(d, s, "Fix the login redirect loop on Safari");
    const r = say(d, s, prompt);
    assert.equal(r, null, `no recall or pull note: ${prompt.slice(0, 60)}`);
  }
  // A sub-agent's prompt never gets one, whatever it says.
  say(d, "a-1", "Fix the login redirect loop on Safari");
  assert.equal(say(d, "a-1", cases.recall[0][0], { agent_id: "agent-7" }), null);
  assert.deepEqual([parkedRows(d).length, droppedRows(d).length], before, "hooks never write Parked or Dropped rows");
});

test("drop: an idea needs --why; bare drop, drop \"<why>\" and drop --thread still close the thread", () => {
  const d = plainRepo();
  const threads = () => readRows(home("threads.jsonl")).filter((r) => r.repo === d);
  const closes = () => threads().filter((r) => r.op === "close").map((r) => r.how);
  for (const args of [["drop", "--why"], ["drop", "x", "--why", ""], ["drop", "--why", "no idea named"]]) {
    say(d, "t-0", "Fix the login redirect loop on Safari");
    const r = cli(d, args, "t-0");
    assert.notEqual(r.code, 0, args.join(" "));
    assert.equal(r.out, 'open-adhd drop "<idea>" --why "<reason>"');
  }
  assert.deepEqual([closes(), droppedRows(d).length], [[], 0], "a refused idea drop closes nothing");
  assert.equal(cli(d, ["drop"], "t-0").code, 0);
  say(d, "t-1", "Add the empty inbox state");
  assert.equal(cli(d, ["drop", "not needed after all"], "t-1").out, "Dropped the thread: Add the empty inbox state");
  say(d, "t-2", "Rename the settings tab");
  const id = threads().findLast((r) => r.op === "open").id;
  assert.equal(cli(d, ["drop", "--thread", id]).code, 0);
  assert.deepEqual(closes(), ["drop", "drop", "drop"]);
  assert.equal(droppedRows(d).length, 0, "closing a thread is not a dropped idea");
});

test("dropping a parked idea closes it as dropped and remembers it", () => {
  const d = plainRepo();
  assert.equal(cli(d, ["park", "Storybook for the design kit"]).code, 0);
  const [p] = parkedRows(d);
  assert.equal(cli(d, ["drop", p.id, "--why", "the kit page is enough"]).out, "Dropped: Storybook for the design kit · open-adhd will say so if it comes up again");
  assert.deepEqual(parkedRows(d).filter((r) => r.op === "close").map((r) => [r.id, r.how]), [[p.id, "dropped"]]);
  assert.deepEqual(droppedRows(d).map((r) => r.text), ["Storybook for the design kit"]);
  assert.deepEqual(outcomesOf(d, eventRows(d).find((e) => e.rule === "park").id), ["dropped"]);
  assert.equal(cli(d, ["parked"]).out, "Nothing parked here.");
  // Its whole text is the name a later prompt must carry.
  assert.ok(say(d, "s-1", "let's set up Storybook for the design kit").systemMessage);
});

test("old NOT NOW lines and NEVER verdicts are brought in once, without loss, and the old files are never changed", () => {
  const d = plainRepo();
  k.init(d, { name: "demo" });
  const notnow = path.join(d, ".openadhd", "notnow.md");
  const triage = path.join(d, ".openadhd", "triage.jsonl");
  fs.appendFileSync(notnow, "- 2026-12-01 new terminal app\n- [x] 2026-12-02 swept already\n- 2026-12-03 new terminal app\n- 2026-12-03 new terminal app\n- undated idea\n");
  fs.writeFileSync(triage, [
    { at: "2026-12-03T10:00:00.000Z", what: "tailwind v4", verdict: "never", why: "no time this month", now: "" },
    { at: "2026-12-04T10:00:00.000Z", what: "a shiny app", verdict: "notnow", why: "later", now: "" },
  ].map((r) => JSON.stringify(r)).join("\n") + "\n");
  const bytes = [fs.readFileSync(notnow, "utf8"), fs.readFileSync(triage, "utf8")];

  const first = cli(d, ["parked", "--json"]);
  assert.deepEqual(JSON.parse(first.out).map((x) => [x.text, x.at.slice(0, 10)]), [
    ["new terminal app", "2026-12-01"], ["new terminal app", "2026-12-03"], ["new terminal app", "2026-12-03"], ["undated idea", new Date().toISOString().slice(0, 10)],
  ], "open lines only; a checked line stays in the old file; repeated lines stay separate");
  assert.equal(cli(d, ["parked", "--json"]).out.length, first.out.length);
  assert.equal(parkedRows(d).length, 4, "read twice, brought in once");
  assert.match(k.compass(d), /NOT NOW 4/);

  const r = say(d, "s-1", "should we move to tailwind v4 now?");
  assert.match(r.systemMessage, /^open-adhd · you dropped tailwind v4 here \d+d ago: no time this month$/);
  assert.deepEqual(droppedRows(d).map((x) => [x.text, x.source]), [["tailwind v4", "migrated"]]);

  // A NEVER verdict given after this change is stored once (its receipt names it), not again by the importer.
  k.triage(d, "a second shiny app", "never", "same as the first");
  say(d, "s-2", "hello");
  assert.deepEqual(droppedRows(d).map((x) => [x.text, x.source]), [["tailwind v4", "migrated"], ["a second shiny app", "triage"]]);
  assert.equal(fs.readFileSync(notnow, "utf8"), bytes[0], "the old notnow.md is never rewritten");
  assert.ok(fs.readFileSync(triage, "utf8").startsWith(bytes[1]), "the old triage rows are kept as they were");
});
