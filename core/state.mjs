// open-adhd core · state files, logs, init. Split out of openadhd.mjs; the entry file re-exports everything here.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { resolveLang } from "./i18n.mjs";

export const VERSION = "0.5.0";
export const STAGES = ["frame", "prove", "ship", "learn", "grow"];
export const DEFAULT_BUDGET = 1; // active build bets; more ideas wait in the queue
export const QUEUE_MAX = 2;
export const DEFAULT_BET_WEEKS = 2;
export const LESSON_BLOCK_MAX = 15;
export const VERDICTS = ["continue", "narrow", "pivot", "stop"];

// ---------- state ----------
export function findRoot(start = process.cwd()) {
  let dir = path.resolve(start);
  for (;;) {
    if (fs.existsSync(path.join(dir, ".openadhd", "state.json"))) return dir;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}
export const kpath = (root, f) => path.join(root, ".openadhd", f);
export function load(root) {
  return JSON.parse(fs.readFileSync(kpath(root, "state.json"), "utf8"));
}
export function save(root, s) {
  fs.writeFileSync(kpath(root, "state.json"), JSON.stringify(s, null, 2) + "\n");
}
export function isOff(root) {
  if (process.env.OPENADHD_OFF === "1") return true;
  if (fs.existsSync(path.join(os.homedir(), ".openadhd", "off"))) return true;
  return !!root && fs.existsSync(kpath(root, "off"));
}
export const appendJsonl = (file, obj) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(obj) + "\n");
};
export const readJsonl = (file) => {
  try {
    return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);
  } catch {
    return [];
  }
};
export const ts = () => new Date().toISOString();
export const days = (ms) => ms / 86400000;

const LOG_MAP = {
  events: path.join("runtime", "events.jsonl"),
  now: "now.jsonl",
  triage: "triage.jsonl",
  demos: "demos.jsonl",
  decisions: "decisions.jsonl",
  lessons: "lessons.jsonl",
};
export function readLogs(root, kind, limit = 50) {
  const rel = LOG_MAP[kind];
  if (!rel) throw new Error(`Unknown log kind: ${kind}. Use: ${Object.keys(LOG_MAP).join(", ")}`);
  const rows = readJsonl(kpath(root, rel));
  const n = Math.max(1, Math.min(500, Number(limit) || 50));
  return rows.slice(-n);
}

export function init(dir, { name, northStar = "", stage = "frame" } = {}) {
  const root = path.resolve(dir);
  if (fs.existsSync(kpath(root, "state.json"))) return { root, created: false };
  fs.mkdirSync(kpath(root, "runtime"), { recursive: true });
  save(root, {
    version: 2,
    name: name || path.basename(root),
    northStar: { who: "", pain: "", promise: "", sentence: northStar },
    nonGoals: [],
    channel: "",
    stage,
    budget: DEFAULT_BUDGET,
    freezeInShip: true,
    bets: [],
    gates: {},
    createdAt: ts(),
  });
  const lang = resolveLang();
  fs.writeFileSync(
    kpath(root, "notnow.md"),
    lang === "ko"
      ? "# NOT NOW\n\n지금은 아닌 것. 적어 두고 NOW로 돌아온다. 주간 정리(/open-adhd:triage) 때 다시 판정한다.\n\n"
      : "# NOT NOW\n\nParked ideas and pulls. Write them here and return to NOW. Review during the weekly sweep (/open-adhd:triage).\n\n",
  );
  for (const f of ["decisions.jsonl", "lessons.jsonl", "demos.jsonl", "triage.jsonl", "now.jsonl"]) fs.writeFileSync(kpath(root, f), "");
  fs.writeFileSync(
    kpath(root, "refs.md"),
    lang === "ko"
      ? "# 레퍼런스 · 라이브러리 · 오픈소스\n\n| 이름 | 링크 | 왜 | 라이선스 | 최근 활동 | 확인한 날 |\n|---|---|---|---|---|---|\n"
      : "# References · Libraries · Open Source\n\n| Name | Link | Why | License | Recent Activity | Checked |\n|---|---|---|---|---|---|\n",
  );
  fs.writeFileSync(kpath(root, ".gitignore"), "runtime/\noff\n");
  return { root, created: true };
}


// ---------- git + runtime session helpers (events, counters, nudges, warning dedup) ----------
export function git(root, args) {
  try {
    return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 32 << 20 });
  } catch (e) {
    return e.stdout ? String(e.stdout) : "";
  }
}
export const lines = (s) => s.split("\n").filter(Boolean);
export function logEvent(root, ev) {
  try { if (root) appendJsonl(kpath(root, path.join("runtime", "events.jsonl")), { at: ts(), ...ev }); } catch {}
}
export function updateSession(root, fn) {
  try {
    if (!root) return null;
    const f = kpath(root, path.join("runtime", "session.json"));
    const cur = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
    fn(cur);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(cur, null, 2));
    return cur;
  } catch {
    return null;
  }
}
export function queueNudge(root, msg) {
  try {
    if (!root || !msg) return;
    const f = kpath(root, path.join("runtime", "pending_nudge.json"));
    const list = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : [];
    if (!list.includes(msg)) list.push(msg);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(list.slice(-3)));
  } catch {}
}
export function drainNudges(root) {
  try {
    if (!root) return [];
    const f = kpath(root, path.join("runtime", "pending_nudge.json"));
    if (!fs.existsSync(f)) return [];
    const list = JSON.parse(fs.readFileSync(f, "utf8"));
    fs.rmSync(f, { force: true });
    return Array.isArray(list) ? list.filter(Boolean) : [];
  } catch {
    return [];
  }
}
export function warnedRecently(root, key) {
  try {
    const f = kpath(root, path.join("runtime", "warned.json"));
    const m = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
    if (m[key] && Date.now() - m[key] < 6 * 3600000) return true;
    m[key] = Date.now();
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(m));
  } catch {}
  return false;
}
