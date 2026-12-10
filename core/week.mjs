// open-adhd core · `open-adhd week` and the Monday line: one repo's last days, worked out from the home records
// (threads.jsonl, parked.jsonl, dropped.jsonl, events.jsonl). Nothing is written except the Monday line's own marker.
import fs from "node:fs";
import path from "node:path";
import { t } from "./i18n.mjs";
import { homeDir, readEvents, repoOf, asScope, isOff, ts, logEvent, updateSession } from "./state.mjs";
import { threadsOf, localDay } from "./thread.mjs";
import { parkedOf, droppedOf } from "./parked.mjs";
import { isTypedRequest } from "./commands.mjs";

const DAY = 86400000;
// A parked idea this old is offered for dropping.
export const PARKED_OLD_DAYS = 14;
// Rows with an id that are not automatic notes: the thread and the parked idea are shown in their own lines.
const NOT_NOTES = new Set(["thread-set", "park"]);
const at = (row) => Date.parse(row?.at) || 0;
const count = (obj, key) => { obj[key] = (obj[key] || 0) + 1; };

/**
 * What happened in this repo in the last `days` days. Counts only; no prompt or command text is read (the records
 * have none). `notes` is one entry per automatic note or guard block: how often it fired and what the outcome rows
 * of those firings say (outcomes not yet recorded are "open"). Never throws on an empty home. The window is the last
 * `days` days up to `now`, or the exact span `from`..`to` (times in ms) when given.
 */
export function weekReport(target, { days = 7, now = Date.now(), from = now - days * DAY, to = now } = {}) {
  const s = asScope(target);
  const repo = repoOf(s);
  const inWin = (row) => { const a = at(row); return a >= from && a <= to; };

  // A session's own thread (just set by the prompt that asks for the line) is not last week.
  const threads = threadsOf(s).filter((th) => !s.session || th.session !== s.session);
  const closed = {};
  for (const th of threads) if (th.closed && inWin({ at: th.closedAt })) count(closed, th.closed);
  const opened = threads.filter((th) => inWin(th)).length;
  const openThreads = threads.filter((th) => !th.closed).length;

  const parked = parkedOf(s);
  const parkedClosed = {};
  for (const it of parked) if (it.closed && inWin({ at: it.closedAt })) count(parkedClosed, it.closed);
  const parkedOpen = parked.filter((it) => !it.closed);

  const dropped = droppedOf(s).filter(inWin).length;

  const events = readEvents(s.root || repo).filter((e) => at(e) <= now);
  const fired = new Map();
  for (const e of events) {
    if (e.rule === "outcome" || NOT_NOTES.has(e.rule) || typeof e.id !== "string" || !inWin(e)) continue;
    fired.set(e.id, e.rule);
  }
  const notes = {};
  for (const rule of fired.values()) (notes[rule] ??= { fired: 0, outcomes: {} }).fired++;
  for (const e of events) {
    const rule = e.rule === "outcome" ? fired.get(e.of) : "";
    if (rule) count(notes[rule].outcomes, String(e.outcome));
  }
  for (const n of Object.values(notes)) {
    const settled = Object.values(n.outcomes).reduce((a, b) => a + b, 0);
    if (n.fired > settled) n.outcomes.open = n.fired - settled;
  }

  // The Monday line itself: how many times it was shown, and the parked ideas closed within 7 days after each showing.
  const shown = events.filter((e) => e.rule === "week-shown" && inWin(e));
  const closedAfter = shown.length
    ? events.filter((e) => e.rule === "outcome" && e.fired === "park" && shown.some((w) => at(e) >= at(w) && at(e) < at(w) + 7 * DAY)).length
    : 0;

  return {
    repo, days, from: new Date(from).toISOString(), to: new Date(to).toISOString(),
    threads: { opened, closed, closedTotal: Object.values(closed).reduce((a, b) => a + b, 0), open: openThreads },
    parked: {
      added: parked.filter(inWin).length, closed: parkedClosed, open: parkedOpen.length,
      old: parkedOpen.filter((it) => (now - at(it)) / DAY > PARKED_OLD_DAYS).length,
    },
    dropped,
    notes,
    mondayLine: { shown: shown.length, parkedClosedAfter: closedAfter },
  };
}

const HOW = ["done", "not", "drop", "replaced", "resumed", "dropped"];
// The word for how a thread or parked idea was closed, in the session language (i18n weekHow: the six words, then "none closed").
const how = (k) => t("weekHow").split("|")[HOW.indexOf(k)] || k;
const list = (obj, order) => order.filter((k) => obj[k]).map((k) => `${obj[k]} ${how(k)}`).join(" · ");

/** The lines `open-adhd week` prints. */
export function weekLines(r) {
  const out = [t("weekHeader", { repo: path.basename(r.repo), from: localDay(Date.parse(r.from)), to: localDay(Date.parse(r.to)) })];
  const th = r.threads;
  out.push(t("weekThreads", { closed: th.closedTotal, how: list(th.closed, ["done", "not", "drop", "replaced"]) || "-", open: th.open }));
  const p = r.parked;
  out.push(t("weekParked", { added: p.added, closed: list(p.closed, ["resumed", "dropped"]) || t("weekHow").split("|")[6], open: p.open, old: p.old, days: PARKED_OLD_DAYS }));
  out.push(t("weekDropped", { n: r.dropped }));
  const names = Object.keys(r.notes).sort();
  if (!names.length) out.push(t("weekNoNotes"));
  for (const name of names) {
    const n = r.notes[name];
    out.push(t("weekNote", { name, fired: n.fired, outcomes: Object.entries(n.outcomes).map(([k, v]) => `${v} ${k}`).join(" · ") }));
  }
  if (r.mondayLine.shown) out.push(t("weekMonday", { shown: r.mondayLine.shown, closed: r.mondayLine.parkedClosedAfter }));
  return out;
}

/** The Monday line, or "" when the last days had nothing worth a line. */
export function mondayText(r) {
  const p = r.parked;
  const closed = r.threads.closedTotal;
  if (!closed && !p.added && !r.dropped && !p.old) return "";
  return t("mondayLine", { closed, added: p.added, dropped: r.dropped, open: r.threads.open, old: p.old ? t("mondayOld", { n: p.old, days: PARKED_OLD_DAYS }) : "" });
}

// ---------- once per week per repo ----------
const weekFile = () => path.join(homeDir(), "week.json");
/**
 * A week is Monday 00:00 to the next Monday 00:00 in the machine's local time zone (the zone `localDay` and "today"
 * use). `weekStartAt` is the start of the week a time falls in, in ms; it moves by calendar days, so a clock change
 * inside the week does not shift it.
 */
export function weekStartAt(time = Date.now(), weeksBack = 0) {
  const d = new Date(time);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) - 7 * weeksBack).getTime();
}
/** The local Monday ("YYYY-MM-DD") of the week a time falls in. */
export function weekStart(time = Date.now()) {
  return localDay(weekStartAt(time));
}
const readWeek = () => { try { return JSON.parse(fs.readFileSync(weekFile(), "utf8")) || {}; } catch { return {}; } };
function markWeek(repo, key) {
  const all = readWeek();
  all[repo] = key;
  fs.mkdirSync(homeDir(), { recursive: true });
  const tmp = `${weekFile()}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(all));
  fs.renameSync(tmp, weekFile());
}

/**
 * The Monday line for the person, with the first prompt of an attended session (`free`: no other line for the person
 * is going out with it): the first time in a calendar week (Monday 00:00 local time to the next) that this repo has
 * something to say about the previous complete week, once per repo. Never for a sub-agent, a session with no id, or a session whose first prompt was not typed by a person (a brief,
 * a notification, a hand-back): that session never gets it. The line
 * goes to the person only, never to the model. Never throws; returns "" when nothing is due.
 */
export function mondayLine(target, prompt, { attended = false, free = true, now = Date.now() } = {}) {
  try {
    const s = asScope(target);
    if (!s.session || isOff(s.root)) return "";
    // One chance per session: its first prompt. A session that began with a brief or a notification never gets one.
    let chance = false;
    updateSession(s, (ses) => { if (ses.firstPrompt === undefined) { ses.firstPrompt = isTypedRequest(prompt) ? "typed" : "other"; chance = ses.firstPrompt === "typed"; } });
    if (!chance || !attended || !free) return "";
    const repo = repoOf(s);
    const key = weekStart(now);
    if (readWeek()[repo] === key) return "";
    // The previous complete week, Monday 00:00 to Sunday 23:59:59.999 (this week's own work is not "last week").
    const text = mondayText(weekReport(s, { now, from: weekStartAt(now, 1), to: weekStartAt(now) - 1 }));
    if (!text) return "";
    markWeek(repo, key);
    logEvent(s, { rule: "week-shown", week: key });
    return text;
  } catch {
    return "";
  }
}
