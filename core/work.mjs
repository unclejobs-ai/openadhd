// open-adhd core · bets, decisions, lessons, demos, NOW, triage. Split out of openadhd.mjs; the entry file re-exports everything here.
import fs from "node:fs";
import path from "node:path";
import { resolveLang, t } from "./i18n.mjs";
import { QUEUE_MAX, DEFAULT_BET_WEEKS, LESSON_BLOCK_MAX, VERDICTS, kpath, load, save, appendJsonl, readJsonl, ts, days, updateSession } from "./state.mjs";
import { CLOSE_HOW, setThread, closeThread, currentThread, targetThread } from "./thread.mjs";
import { parkIdea, dropIdea, resumeParked } from "./parked.mjs";

// ---------- bets / parking / decisions / lessons / demos ----------
export function betAdd(root, title, paths = [], weeks = DEFAULT_BET_WEEKS) {
  const s = load(root);
  const active = s.bets.filter((b) => b.status === "active").length;
  const queued = s.bets.filter((b) => b.status === "queued").length;
  const id = "B" + (s.bets.length + 1);
  const due = new Date(Date.now() + weeks * 7 * 86400000).toISOString();
  if (active < s.budget) {
    s.bets.push({ id, title, paths, status: "active", startedAt: ts(), due, weeks });
  } else if (queued < QUEUE_MAX) {
    s.bets.push({ id, title, paths, status: "queued", queuedAt: ts(), weeks });
  } else {
    throw new Error(t("betBudgetExceeded", { active, budget: s.budget, queued, qmax: QUEUE_MAX }));
  }
  save(root, s);
  return id;
}
export function betDone(root, id, status = "done") {
  const s = load(root);
  const b = s.bets.find((x) => x.id === id);
  if (!b) throw new Error(t("betNotFound", { id }));
  b.status = status;
  b.endedAt = ts();
  const next = s.bets.find((x) => x.status === "queued");
  if (next && s.bets.filter((x) => x.status === "active").length < s.budget) {
    next.status = "active"; next.startedAt = ts();
    next.due = new Date(Date.now() + (next.weeks || DEFAULT_BET_WEEKS) * 7 * 86400000).toISOString();
  }
  save(root, s);
  return next?.status === "active" ? next.id : null;
}
/** NOT NOW is a parked item (parked.mjs), kept in the home folder per repo; .openadhd/notnow.md is no longer written. */
export function notNow(target, idea, why = "", source = "cli") {
  return parkIdea(target, idea, { why, source });
}
export function decide(root, d) {
  const rec = { at: ts(), ...d };
  appendJsonl(kpath(root, "decisions.jsonl"), rec);
  return rec;
}
export function verdict(root, v, why) {
  if (!VERDICTS.includes(v)) throw new Error(t("verdictInvalid"));
  if (!why) throw new Error(t("verdictWhyRequired"));
  const s = load(root);
  decide(root, { question: `${s.stage} verdict`, options: VERDICTS, chose: v, why, kind: "verdict" });
  if (v === "stop") { s.stoppedFrom = s.stage; s.stage = "stopped"; }
  if (v === "pivot") { s.pivots = (s.pivots || 0) + 1; s.stage = "frame"; }
  save(root, s);
  return s.stage;
}
export function lesson(root, mistake, rule) {
  if (!mistake || !rule) throw new Error(t("lessonUsage"));
  appendJsonl(kpath(root, "lessons.jsonl"), { at: ts(), mistake, rule });
  // Harness engineering (Mitchell Hashimoto): every mistake becomes a line the agent reads at start.
  const file = path.join(root, "AGENTS.md");
  const start = "<!-- open-adhd:lessons:start -->", end = "<!-- open-adhd:lessons:end -->";
  const all = readJsonl(kpath(root, "lessons.jsonl"));
  const recent = all.slice(-LESSON_BLOCK_MAX);
  const older = all.length - recent.length;
  const lang = resolveLang();
  const heading = lang === "ko" ? "## open-adhd lessons (open-adhd lesson으로만 추가)" : "## open-adhd lessons (managed by `open-adhd lesson`)";
  const body = recent.map((l) => `- ${l.rule} — ${l.at.slice(0, 10)}: ${l.mistake}`);
  if (older > 0) body.push(t("lessonOlder", { n: older }, lang));
  const block = `${start}\n${heading}\n${body.join("\n")}\n${end}`;
  const cur = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const next = cur.includes(start) ? cur.replace(new RegExp(`${start}[\\s\\S]*?${end}`), block) : (cur ? cur.trimEnd() + "\n\n" : "") + block + "\n";
  fs.writeFileSync(file, next);
  return all.length;
}
export function demo(root, what) {
  appendJsonl(kpath(root, "demos.jsonl"), { at: ts(), what });
  updateSession(root, (ses) => { ses.toolCallsSinceCommit = 0; });
}

// ---------- NOW / NOT NOW / NEVER (one thing held, 30-second verdict on every pull) ----------
// NOW is the thread (thread.mjs): kept in the home folder per repo and session, so it works with no init. `target` is a
// root path or a scope ({ root, cwd, session }). Old .openadhd/now.jsonl rows are brought in once and never rewritten.
export function setNow(target, thing) {
  const th = setThread(target, thing, "explicit");
  if (!th) throw new Error("open-adhd: could not save the thread (switched off, or ~/.openadhd is not writable)");
  // Setting a parked idea as the thread takes it out of Parked.
  resumeParked(target, th.text);
  return th;
}
/** Close the current thread: how is done | not | drop (true / false mean done / not). Throws when there is none. */
export function closeNow(target, how, output = "", id = "") {
  const h = how === true ? "done" : how === false ? "not" : how;
  if (!CLOSE_HOW.includes(h)) throw new Error("close: done | not | drop");
  const th = targetThread(target, id);
  if (!th) throw new Error(t("nowMissing"));
  return closeThread(target, th, h, output);
}
export function nowThing(target) {
  return currentThread(target)?.text || "";
}
export function triage(root, what, v, why = "") {
  if (!["now", "notnow", "never"].includes(v)) throw new Error(t("triageInvalid"));
  if (!what) throw new Error(t("triageUsage"));
  // NOT NOW parks the pull and NEVER drops it (parked.mjs); the receipt names the dropped item, so it is not imported twice.
  const now = nowThing(root);
  if (v === "notnow") notNow(root, what, why, "triage");
  const dropped = v === "never" ? dropIdea(root, what, why || "NEVER (triage)", { source: "triage" }).id : "";
  appendJsonl(kpath(root, "triage.jsonl"), { at: ts(), what, verdict: v, why, now, ...(dropped ? { dropped } : {}) });
  if (v === "now") setNow(root, what);
}
export function daysSinceDemo(root) {
  const d = readJsonl(kpath(root, "demos.jsonl")).pop();
  return d ? days(Date.now() - new Date(d.at)) : Infinity;
}
