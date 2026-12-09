// open-adhd core · Parked (= NOT NOW) and Dropped (= NEVER): ideas deferred or decided against. Kept per repo in the
// home folder, so they work in any repo with no init. Rows are only appended, never rewritten:
//   parked.jsonl   { op: "park",  id, repo, session, text, why?, source: cli|triage|migrated, ev, at }
//                  { op: "close", id, repo, how: resumed|dropped, at }
//   dropped.jsonl  { op: "drop",  id, repo, session, text, why, source: cli|triage|migrated, at }
// Only explicit commands write new items (park, notnow, drop --why, triage); a hook never does, except that the first
// read of a repo (which can happen inside a hook) brings in its old notnow.md / triage.jsonl rows once. Records (events.jsonl)
// carry ids only, never the text: "park" is a fired row (id = the item's `ev`) whose outcome row is the close; "drop"
// is a plain row; "drop-recall" is a fired row (kind "recall") settled like a pull note.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { t } from "./i18n.mjs";
import { homeDir, appendJsonl, readJsonl, ts, logEvent, repoOf, isOff, kpath, hash, asScope, updateSession, fire } from "./state.mjs";
import { oneLine, daysAgo } from "./thread.mjs";

export const parkedFile = () => path.join(homeDir(), "parked.jsonl");
export const droppedFile = () => path.join(homeDir(), "dropped.jsonl");
const newId = () => crypto.randomBytes(4).toString("hex");
const norm = (s) => oneLine(s).toLowerCase();
// A name shorter than this is never matched in a prompt or command (too many accidental hits).
const NAME_MIN = 2;
// A recall is not repeated within this time in one session file (also the repo's file when a host passes no session).
const RECALL_MS = 6 * 3600000;

function foldParked(rows, repo) {
  const byId = new Map();
  for (const r of rows) {
    if (!r || r.repo !== repo || typeof r.id !== "string") continue;
    const it = byId.get(r.id);
    if (r.op === "park" && !it) byId.set(r.id, { id: r.id, text: String(r.text || ""), why: r.why ? String(r.why) : "", source: r.source, ev: r.ev, at: r.at, closed: "" });
    else if (r.op === "close" && it && !it.closed) Object.assign(it, { closed: String(r.how || ""), closedAt: r.at });
  }
  return [...byId.values()];
}
function foldDropped(rows, repo) {
  const byId = new Map();
  for (const r of rows) {
    if (!r || r.repo !== repo || r.op !== "drop" || typeof r.id !== "string" || byId.has(r.id)) continue;
    byId.set(r.id, { id: r.id, text: String(r.text || ""), why: String(r.why || ""), source: r.source, at: r.at });
  }
  return [...byId.values()];
}

/**
 * Open `- ` lines of an old .openadhd/notnow.md become parked items once (source "migrated"); checked `- [x]` lines
 * were already settled and stay only in the old file. A line is known by its repo, text and how many identical lines
 * came before it, so it is brought in once even if other lines are edited. The old file is read only.
 */
function importOldNotNow(s, repo, list) {
  let text = "";
  try { text = fs.readFileSync(kpath(s.root, "notnow.md"), "utf8"); } catch { return false; }
  const have = new Set(list.map((it) => it.id));
  const seen = new Map();
  let wrote = false;
  for (const line of text.split("\n")) {
    const m = line.match(/^- (?!\[[xX]\])(?:(\d{4}-\d{2}-\d{2})\s+)?(.+)$/);
    if (!m || !m[2].trim()) continue;
    const n = (seen.get(line) || 0) + 1;
    seen.set(line, n);
    const id = "m-" + hash(`${repo}\0${line}\0${n}`);
    if (have.has(id)) continue;
    const ev = newId();
    appendJsonl(parkedFile(), { op: "park", id, repo, session: "", text: m[2].trim(), source: "migrated", ev, at: m[1] ? `${m[1]}T00:00:00.000Z` : ts() });
    logEvent(s, { rule: "park", id: ev, parked: id, source: "migrated" });
    have.add(id);
    wrote = true;
  }
  return wrote;
}
/**
 * NEVER verdicts in an old .openadhd/triage.jsonl become dropped items once (source "migrated"). A triage row written
 * after this change names the dropped item it created (`dropped`) and is skipped. The old file is read only.
 */
function importOldNever(s, repo, list) {
  const rows = readJsonl(kpath(s.root, "triage.jsonl"));
  const have = new Set(list.map((it) => it.id));
  let wrote = false;
  for (const [i, r] of rows.entries()) {
    if (!r || r.verdict !== "never" || r.dropped || typeof r.what !== "string" || !r.what.trim()) continue;
    const id = "m-" + hash(`${repo}\0${i}\0${r.at}\0${r.what}`);
    if (have.has(id)) continue;
    appendJsonl(droppedFile(), { op: "drop", id, repo, session: "", text: r.what.trim(), why: String(r.why || ""), source: "migrated", at: r.at || ts() });
    logEvent(s, { rule: "drop", dropped: id, source: "migrated" });
    have.add(id);
    wrote = true;
  }
  return wrote;
}
/** The parked items of a repo (open and closed), oldest first; old NOT NOW lines are brought in on first read. */
export function parkedOf(target) {
  const s = asScope(target);
  const repo = repoOf(s);
  const list = foldParked(readJsonl(parkedFile()), repo);
  try {
    if (s.root && !isOff(s.root) && importOldNotNow(s, repo, list)) return foldParked(readJsonl(parkedFile()), repo);
  } catch {}
  return list;
}
export const openParked = (target) => parkedOf(target).filter((it) => !it.closed);
/** The dropped items of a repo, oldest first; old NEVER verdicts are brought in on first read. */
export function droppedOf(target) {
  const s = asScope(target);
  const repo = repoOf(s);
  const list = foldDropped(readJsonl(droppedFile()), repo);
  try {
    if (s.root && !isOff(s.root) && importOldNever(s, repo, list)) return foldDropped(readJsonl(droppedFile()), repo);
  } catch {}
  return list;
}

/** The open parked item named by `key`: its id, or its text (case and spacing ignored). */
export function findParked(target, key) {
  const k = norm(key);
  if (!k) return null;
  return openParked(target).findLast((it) => it.id === String(key).trim() || norm(it.text) === k) || null;
}
function closeParked(s, it, how) {
  appendJsonl(parkedFile(), { op: "close", id: it.id, repo: repoOf(s), how, at: ts() });
  logEvent(s, { rule: "outcome", of: it.ev, fired: "park", outcome: how, parked: it.id });
}

/** Park an idea in this repo. Returns the item; throws when the text is empty or the home folder cannot be written. */
export function parkIdea(target, text, { why = "", source = "cli" } = {}) {
  const s = asScope(target);
  const line = oneLine(text);
  if (!line) throw new Error(t("parkUsage"));
  if (isOff(s.root)) throw new Error("open-adhd is switched off");
  const it = { id: newId(), text: line, why: oneLine(why), source, ev: newId(), at: ts(), closed: "" };
  appendJsonl(parkedFile(), { op: "park", id: it.id, repo: repoOf(s), session: s.session || "", text: it.text, ...(it.why ? { why: it.why } : {}), source, ev: it.ev, at: it.at });
  logEvent(s, { rule: "park", id: it.ev, parked: it.id, source });
  return it;
}
/** A thread set with the same text as an open parked item resumes it (closed "resumed"). Returns the item or null. */
export function resumeParked(target, text) {
  try {
    const s = asScope(target);
    if (isOff(s.root)) return null;
    const it = findParked(s, text);
    if (it) closeParked(s, it, "resumed");
    return it;
  } catch {
    return null;
  }
}
/**
 * Drop an idea with a reason: remembered, so a later prompt or install naming it says so. An open parked item with
 * that id or text is closed "dropped" and its text is used. Returns the dropped item; throws without text or reason.
 */
export function dropIdea(target, key, why, { source = "cli" } = {}) {
  const s = asScope(target);
  const reason = oneLine(why);
  if (!oneLine(key) || !reason) throw new Error(t("dropUsage"));
  if (isOff(s.root)) throw new Error("open-adhd is switched off");
  const parked = findParked(s, key);
  const it = { id: newId(), text: parked ? parked.text : oneLine(key), why: reason, source, at: ts() };
  appendJsonl(droppedFile(), { op: "drop", id: it.id, repo: repoOf(s), session: s.session || "", text: it.text, why: it.why, source, at: it.at });
  logEvent(s, { rule: "drop", dropped: it.id, source });
  if (parked) closeParked(s, parked, "dropped");
  return it;
}

const escapeRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * True when `text` names `name` as a whole word or phrase, case ignored. A letter or digit may not come right before
 * it, nor a Latin letter or digit right after it (so a Korean particle may follow: "레디스를" names "레디스").
 */
export function mentionsName(text, name) {
  const n = oneLine(name);
  if (Array.from(n).length < NAME_MIN) return false;
  const tail = /[A-Za-z0-9]$/.test(n) ? "(?![A-Za-z0-9])" : "";
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(n).replace(/ /g, "\\s+")}${tail}`, "iu").test(String(text ?? ""));
}
/**
 * The first dropped item of this repo that `text` names and that this session was not told about in the last 6 hours.
 * It is marked told and a fired "drop-recall" row is written. Returns { model, user } lines, or null. Never throws.
 */
export function recallDropped(target, text, where) {
  try {
    const s = asScope(target);
    if (isOff(s.root)) return null;
    const hits = droppedOf(s).filter((it) => mentionsName(text, it.text));
    if (!hits.length) return null;
    let hit = null;
    updateSession(s, (ses) => {
      const now = Date.now();
      const told = Object.fromEntries(Object.entries(ses.recalled && typeof ses.recalled === "object" && !Array.isArray(ses.recalled) ? ses.recalled : {}).filter(([, at]) => now - at < RECALL_MS));
      hit = hits.findLast((it) => !told[norm(it.text)]) || null;
      if (hit) told[norm(hit.text)] = now;
      ses.recalled = told;
    });
    if (!hit) return null;
    fire(s, "recall", { rule: "drop-recall", dropped: hit.id, where });
    const n = daysAgo(hit.at);
    const v = { name: oneLine(hit.text), why: oneLine(hit.why), age: n === 0 ? t("ageToday") : n === 1 ? t("ageYesterday") : t("ageDays", { n }) };
    return { model: t("droppedRecallModel", v), user: t("droppedRecallUser", v) };
  } catch {
    return null;
  }
}
