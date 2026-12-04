#!/usr/bin/env node
// open-adhd core (Aim · Decide · Hold · Deliver): zero-dependency ESM core shared by CLI, MCP, and every agent adapter.
// Fail-open by design: an internal error never stops the agent.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolveLang, stageLabel, verdictLabel, t } from "./i18n.mjs";
import { analyzePatterns, normalizeCommandSig } from "./patterns.mjs";

export { analyzePatterns, normalizeCommandSig } from "./patterns.mjs";
export { resolveLang, stageLabel, verdictLabel } from "./i18n.mjs";

export const VERSION = "0.5.0";
export const STAGES = ["frame", "prove", "ship", "learn", "grow"];
const DEFAULT_BUDGET = 1; // active build bets; more ideas wait in the queue
const QUEUE_MAX = 2;
const DEFAULT_BET_WEEKS = 2;
const LESSON_BLOCK_MAX = 15;
const VERDICTS = ["continue", "narrow", "pivot", "stop"];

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
const kpath = (root, f) => path.join(root, ".openadhd", f);
export function load(root) {
  return JSON.parse(fs.readFileSync(kpath(root, "state.json"), "utf8"));
}
function save(root, s) {
  fs.writeFileSync(kpath(root, "state.json"), JSON.stringify(s, null, 2) + "\n");
}
export function isOff(root) {
  if (process.env.OPENADHD_OFF === "1") return true;
  if (fs.existsSync(path.join(os.homedir(), ".openadhd", "off"))) return true;
  return !!root && fs.existsSync(kpath(root, "off"));
}
const appendJsonl = (file, obj) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(obj) + "\n");
};
const readJsonl = (file) => {
  try {
    return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);
  } catch {
    return [];
  }
};
const ts = () => new Date().toISOString();
const days = (ms) => ms / 86400000;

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

// ---------- compass (facts, short, KV-cache friendly) ----------
export function compass(root, { lang = resolveLang(), includePattern = true } = {}) {
  const s = load(root);
  const ns = s.northStar?.sentence || "";
  const active = s.bets.filter((b) => b.status === "active");
  const queued = s.bets.filter((b) => b.status === "queued").length;
  const parked = (fs.existsSync(kpath(root, "notnow.md")) ? fs.readFileSync(kpath(root, "notnow.md"), "utf8").match(/^- /gm) || [] : []).length;
  const bet = active.map((b) => {
    const left = b.due ? Math.ceil(days(new Date(b.due) - Date.now())) : null;
    const due = left === null ? "" : left < 0 ? ` · ${t("dueOverdue", { n: -left }, lang)}` : ` · ${t("dueLeft", { n: left }, lang)}`;
    return `${b.id} ${b.title}${b.paths?.length ? ` (${b.paths.join(", ")})` : ""}${due}`;
  }).join(" / ") || t("none", {}, lang);
  const idx = STAGES.indexOf(s.stage) >= 0 ? STAGES.indexOf(s.stage) + " " : "";
  const nonGoals = s.nonGoals?.length ? t("compassNonGoals", { items: s.nonGoals.slice(0, 3).join(" · ") }, lang) : "";
  const out = [
    t("compassLine1", { name: s.name, idx, stage: stageLabel(s.stage, lang), north: ns || t("notSet", {}, lang) }, lang),
    t("compassLine2", { bet, queued, parked, nonGoals }, lang),
    t("compassLine3", { now: nowThing(root) || t("noNowHint", {}, lang) }, lang),
  ];
  if (includePattern) {
    const pat = analyzePatterns(root, { lang });
    if (pat.compassLine) out.push(pat.compassLine);
  }
  return out.join("\n");
}

function fileSig(file) {
  try { const st = fs.statSync(file); return `${st.mtimeMs}:${st.size}`; } catch { return ""; }
}
function compassHash(root) {
  try {
    const patIds = analyzePatterns(root).signals.map((s) => s.id).join(",");
    return `${fileSig(kpath(root, "state.json"))}|${fileSig(kpath(root, "now.jsonl"))}|${patIds}`;
  } catch {
    return "";
  }
}

export function statusSnapshot(root, { includeCheck = false, includePatterns = true, lang = resolveLang() } = {}) {
  const s = load(root);
  const activeBet = s.bets.find((b) => b.status === "active") || null;
  const queuedBets = s.bets.filter((b) => b.status === "queued");
  const snap = {
    version: VERSION,
    root,
    lang: resolveLang(lang),
    compass: compass(root, { lang, includePattern: includePatterns }),
    stage: s.stage,
    stageLabel: stageLabel(s.stage, lang),
    northStar: s.northStar,
    nonGoals: s.nonGoals || [],
    channel: s.channel || "",
    now: nowThing(root) || null,
    activeBet,
    queuedBets,
    gate: gate(root, undefined, { lang }),
  };
  if (includePatterns) snap.patterns = analyzePatterns(root, { lang });
  if (includeCheck) snap.check = check(root, { lang });
  return snap;
}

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
export function notNow(root, idea) {
  fs.appendFileSync(kpath(root, "notnow.md"), `- ${ts().slice(0, 10)} ${idea}\n`);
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
export function setNow(root, thing) {
  const d = ts().slice(0, 10);
  const existing = readJsonl(kpath(root, "now.jsonl"));
  const prev = existing.find((x) => x.date === d);
  if (prev && prev.did === undefined && prev.thing && prev.thing !== thing) {
    logEvent(root, { rule: "now-overwrite", from: prev.thing, to: thing });
  }
  const all = existing.filter((x) => x.date !== d);
  all.push({ ...(prev || {}), date: d, thing, at: ts(), did: undefined, closedAt: undefined });
  fs.writeFileSync(kpath(root, "now.jsonl"), all.map((x) => JSON.stringify(x)).join("\n") + "\n");
}
export function closeNow(root, did, output = "") {
  const d = ts().slice(0, 10);
  const rows = readJsonl(kpath(root, "now.jsonl"));
  const row = rows.find((x) => x.date === d) || [...rows].reverse().find((x) => x.did === undefined);
  if (!row) throw new Error(t("nowMissing"));
  row.did = did; row.output = output; row.closedAt = ts();
  fs.writeFileSync(kpath(root, "now.jsonl"), rows.map((x) => JSON.stringify(x)).join("\n") + "\n");
}
export function nowThing(root) {
  const rows = readJsonl(kpath(root, "now.jsonl"));
  const d = ts().slice(0, 10);
  const today = rows.find((x) => x.date === d);
  if (today) return today.did === undefined ? today.thing : "";
  const open = [...rows].reverse().find((x) => x.did === undefined);
  return open ? open.thing : "";
}
export function triage(root, what, v, why = "") {
  if (!["now", "notnow", "never"].includes(v)) throw new Error(t("triageInvalid"));
  if (!what) throw new Error(t("triageUsage"));
  appendJsonl(kpath(root, "triage.jsonl"), { at: ts(), what, verdict: v, why, now: nowThing(root) });
  if (v === "notnow") notNow(root, what + (why ? ` — ${why}` : ""));
  if (v === "now") setNow(root, what);
}
function daysSinceDemo(root) {
  const d = readJsonl(kpath(root, "demos.jsonl")).pop();
  return d ? days(Date.now() - new Date(d.at)) : Infinity;
}

// ---------- repo check ----------
function git(root, args) {
  try {
    return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 32 << 20 });
  } catch (e) {
    return e.stdout ? String(e.stdout) : "";
  }
}
const lines = (s) => s.split("\n").filter(Boolean);
const EXCLUDE = ["*/node_modules/*", "node_modules/*", "dist/*", "*/dist/*", "*.lock", "*package-lock.json", ".openadhd/*"].map((g) => ":(exclude)" + g);
const CODE_ONLY = [...EXCLUDE, ...["*.md", "*.txt", "*.css", "*.svg", "*.json", ".claude/*", ".codex/*", "docs/*", "design/*", "drivers/*", "*__tests__*", "test/*", "*/test/*", "tests/*", "*/tests/*", "Tests/*", "*/Tests/*", "e2e/*", "*/e2e/*", "*fixtures*", "*.test.*", "*.spec.*", "*_test.*", "*Tests.swift"].map((g) => ":(exclude)" + g)];
const SECRET_RE = "(AKIA[0-9A-Z]{16}|sk-ant-[A-Za-z0-9_-]{20,}|sk-(proj-)?[A-Za-z0-9]{32,}|ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35}|-----BEGIN ([A-Z]+ )?PRIVATE KEY-----|polar_(oat|pat|at)_[A-Za-z0-9]{20,}|sk_live_[A-Za-z0-9]{20,})";
const isCode = (f) => /\.(ts|tsx|js|jsx|mjs|cjs|swift|rs|go|py|kt|java|rb|c|cc|cpp|vue|svelte)$/.test(f) && !/(^|\/)(node_modules|dist|build|vendor)\//.test(f);
const isTest = (f) => /(^|\/)(tests?|__tests__|spec|Tests|e2e)\/|[._-](test|spec)\.|Tests?\.swift$|_test\.(go|py|rs)$/.test(f);

export function check(root, { lang = resolveLang() } = {}) {
  const ko = resolveLang(lang) === "ko";
  const r = { root, items: [] };
  const add = (id, status, label, detail = "") => r.items.push({ id, status, label, detail });
  const isGit = git(root, ["rev-parse", "--is-inside-work-tree"]).trim() === "true";
  let s = null;
  try { s = load(root); } catch {}

  if (s) {
    add("northStar", s.northStar?.sentence ? "ok" : "fail", ko ? "북극성 한 문장" : "One-sentence north star", s.northStar?.sentence || (ko ? "/open-adhd:aim으로 정하세요" : "Set via /open-adhd:aim"));
    add("nonGoals", (s.nonGoals?.length || 0) >= 3 ? "ok" : "warn", ko ? "하지 않을 것 3개 이상" : "At least 3 non-goals", `${s.nonGoals?.length || 0}`);
    const active = s.bets.filter((b) => b.status === "active");
    add("budget", active.length <= s.budget ? "ok" : "fail", ko ? "진행 중인 내기" : "Active bet budget", `${active.length}/${s.budget}`);
    const overdue = active.filter((b) => b.due && new Date(b.due) < new Date());
    add("overdue", overdue.length ? "warn" : "ok", ko ? "기한 지난 내기" : "Overdue bets", overdue.length ? overdue.map((b) => `${b.id} ${b.title}`).join(", ") + (ko ? " → 끝내기·좁히기·접기 중 하나" : " -> finish, narrow, or drop") : t("none", {}, lang));
  } else {
    add("state", "warn", ko ? "open-adhd 상태 없음" : "No open-adhd state", "open-adhd init");
  }
  if (!isGit) { add("git", "warn", ko ? "git 저장소 아님" : "Not a git repository", ""); return finish(r); }

  const status = lines(git(root, ["status", "--porcelain"]));
  let oldest = 0;
  for (const l of status.slice(0, 400)) {
    const f = l.slice(3).split(" -> ").pop().replace(/^"|"$/g, "");
    try { const age = days(Date.now() - fs.statSync(path.join(root, f)).mtimeMs); if (age > oldest) oldest = age; } catch {}
  }
  const dirtyBad = status.length > 50 || (status.length > 0 && oldest > 7);
  add("dirty", dirtyBad ? (status.length > 50 ? "fail" : "warn") : "ok", ko ? "커밋 안 한 변경" : "Uncommitted changes", `${status.length}${status.length ? (ko ? `, 가장 오래된 것 ${Math.floor(oldest)}일` : `, oldest ${Math.floor(oldest)}d`) : ""}`);

  const br = lines(git(root, ["for-each-ref", "--format=%(committerdate:unix) %(refname:short)", "refs/heads"]));
  const fresh = br.filter((l) => days(Date.now() - Number(l.split(" ")[0]) * 1000) <= 14).length;
  add("branches", fresh <= 3 ? "ok" : "warn", ko ? "최근 2주 활동 브랜치 (권장 3개 이하)" : "Active branches in 14d (<=3 recommended)", `${fresh} / ${br.length}`);
  const behind = git(root, ["rev-list", "--count", "HEAD..@{u}"]).trim();
  if (behind) add("behind", Number(behind) === 0 ? "ok" : "warn", ko ? "원격보다 뒤처짐 (마지막 fetch 기준)" : "Commits behind upstream", `${behind}`);

  const files = lines(git(root, ["ls-files"]));
  const wf = files.filter((f) => /^\.github\/workflows\/.+\.ya?ml$/.test(f) || f === ".gitlab-ci.yml" || f.startsWith(".circleci/"));
  add("ci", wf.length ? "ok" : "fail", ko ? "자동 검사(CI) 설정" : "CI configuration", wf.length ? wf.slice(0, 3).join(", ") : t("none", {}, lang));

  const log = git(root, ["log", "-n", "20", "--name-only", "--format=@@%h"]).split("@@").slice(1);
  let codeOnly = 0, codeCommits = 0;
  for (const c of log) {
    const fs_ = lines(c).slice(1);
    const code = fs_.filter((f) => isCode(f) && !isTest(f)).length;
    if (!code) continue;
    codeCommits++;
    if (!fs_.some(isTest)) codeOnly++;
  }
  if (codeCommits) add("testsWithChanges", codeOnly / codeCommits <= 0.7 ? "ok" : "warn", ko ? "최근 코드 커밋 중 테스트 없이 바뀐 비율" : "Recent code commits without tests", `${codeOnly}/${codeCommits}`);

  const versions = collectVersions(root, files);
  const uniq = [...new Set(versions.map((v) => v.version))];
  if (versions.length) add("versions", uniq.length <= 1 ? "ok" : "warn", ko ? "앱 버전 표기 한 가지" : "Single consistent app version", versions.map((v) => `${v.file}=${v.version}`).slice(0, 6).join(", "));

  const personal = lines(git(root, ["grep", "-I", "-l", "-E", "(/Users/|/home/)[A-Za-z0-9._-]+/|[A-Za-z]:\\\\Users\\\\[A-Za-z0-9._-]+", "--", ".", ...CODE_ONLY]));
  add("personalPaths", personal.length ? "warn" : "ok", ko ? "출시 코드에 개인 경로" : "Personal paths in shipped code", personal.length ? `${personal.length}: ${personal.slice(0, 4).join(", ")}` : t("none", {}, lang));
  const ips = lines(git(root, ["grep", "-I", "-l", "-E", "(^|[^0-9.])(100\\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])|192\\.168|10\\.[0-9]{1,3}|172\\.(1[6-9]|2[0-9]|3[01]))\\.[0-9]{1,3}\\.[0-9]{1,3}([^0-9]|$)", "--", ".", ...CODE_ONLY]));
  add("privateIPs", ips.length ? "warn" : "ok", ko ? "출시 코드에 사설 IP" : "Private IPs in shipped code", ips.length ? `${ips.length}: ${ips.slice(0, 4).join(", ")}` : t("none", {}, lang));
  const empty = lines(git(root, ["grep", "-I", "-n", "-i", "-E", "(product_?id|organi[sz]ation_?id|org_?id|price_?id|checkout_?url|merchant_?id|store_?id)[\"']?[[:space:]]*[:=][[:space:]]*[\"'][\"']", "--", ".", ...CODE_ONLY]));
  add("emptyPayment", empty.length ? "fail" : "ok", ko ? "결제 설정 빈 값" : "Empty payment config values", empty.length ? empty.slice(0, 3).map((l) => l.split(":").slice(0, 2).join(":")).join(", ") : t("none", {}, lang));
  const secrets = lines(git(root, ["grep", "-I", "-l", "-E", SECRET_RE, "--", ".", ...EXCLUDE, ...["*gitleaks*", "*fixtures*", "*.snap", "*/testdata/*"].map((g) => ":(exclude)" + g)]));
  add("secrets", secrets.length ? "fail" : "ok", ko ? "저장소에 비밀 키 모양 문자열" : "Secret-like tokens in repository", secrets.length ? `${secrets.length}: ${secrets.slice(0, 4).join(", ")} (values redacted; re-check with gitleaks)` : t("none", {}, lang));
  return finish(r);
}
function finish(r) {
  const w = { ok: 1, warn: 0.5, fail: 0 };
  r.score = r.items.length ? Math.round((r.items.reduce((n, i) => n + w[i.status], 0) / r.items.length) * 100) : 0;
  return r;
}
function collectVersions(root, files) {
  const out = [];
  const read = (f) => { try { return fs.readFileSync(path.join(root, f), "utf8"); } catch { return ""; } };
  for (const f of files) {
    const base = path.basename(f);
    if (/(^|\/)(node_modules|vendor|examples?|fixtures?|tests?|services|packages|tools|scripts|site|promo[^/]*)\//.test(f)) continue;
    const depth = f.split("/").length;
    if (base === "package.json" && depth <= 2) { const m = read(f).match(/"version"\s*:\s*"([^"]+)"/); if (m && m[1] !== "0.0.0") out.push({ file: f, version: m[1] }); }
    else if (base === "Cargo.toml" && depth <= 3) { const m = read(f).match(/^\s*version\s*=\s*"([^"]+)"/m); if (m) out.push({ file: f, version: m[1] }); }
    else if (base === "Info.plist" && depth <= 4) { const m = read(f).match(/CFBundleShortVersionString<\/key>\s*<string>([^<$]+)<\/string>/); if (m) out.push({ file: f, version: m[1] }); }
    else if (base === "pyproject.toml" && depth <= 2) { const m = read(f).match(/^\s*version\s*=\s*"([^"]+)"/m); if (m) out.push({ file: f, version: m[1] }); }
  }
  return out.slice(0, 12);
}

// ---------- gates ----------
const GATES = {
  frame: [
    { id: "northStar", ko: "북극성 한 문장", en: "One-sentence north star", auto: "northStar" },
    { id: "nonGoals", ko: "하지 않을 것 3개 이상", en: "At least 3 non-goals", auto: "nonGoals" },
    { id: "commitment", ko: "대상 사용자가 시간·돈·평판 중 하나를 걸었다", en: "Target user committed time, money, or reputation" },
    { id: "alternatives", ko: "지금 그 사람들이 쓰는 대안을 직접 써 보고 차이를 적음", en: "Tried current alternatives first-hand and noted gaps" },
    { id: "channel", ko: "첫 사용자를 어디서 데려올지(판매 경로) 한 줄 가설", en: "One-line acquisition channel hypothesis" },
  ],
  prove: [
    { id: "pretotype", ko: "만들기 전에 가짜 시제품으로 수요를 쟀다", en: "Tested demand with a cheap pretotype before building" },
    { id: "tracer", ko: "핵심 흐름 하나가 끝까지 돈다 (데모)", en: "One thin end-to-end tracer flow works (demoed)" },
    { id: "oneUser", ko: "내가 아닌 한 사람이 써 봤다", en: "At least one person besides you used it" },
    { id: "externalWaits", ko: "기다려야 하는 외부 일을 신청함 (서명, 결제, 심사)", en: "Started external waits (signing, payment, store review)" },
    { id: "budget", ko: "범위 예산 안", en: "Within active bet budget", auto: "budget" },
  ],
  ship: [
    { id: "ci", ko: "PR 자동 검사", en: "PR CI checks enabled", auto: "ci" },
    { id: "emptyPayment", ko: "결제 설정 빈 값 없음", en: "No empty payment config values", auto: "emptyPayment" },
    { id: "secrets", ko: "비밀 키 없음", en: "No secret-like tokens in repo", auto: "secrets" },
    { id: "personalPaths", ko: "출시 코드에 개인 경로 없음", en: "No personal paths in shipped code", auto: "personalPaths" },
    { id: "privateIPs", ko: "출시 코드에 사설 IP 없음", en: "No private IPs in shipped code", auto: "privateIPs" },
    { id: "cleanInstall", ko: "깨끗한 기기에서 설치 → 결제 → 업데이트", en: "Clean-machine install -> pay -> update rehearsal" },
    { id: "signedOrHttps", ko: "서명·공증 또는 공개 HTTPS", en: "Code signing/notarization or public HTTPS" },
  ],
  learn: [
    { id: "channelRun", ko: "판매 경로 하나를 실제로 돌려 사람을 데려왔다", en: "Ran one acquisition channel and brought real users" },
    { id: "metric", ko: "핵심 지표 하나를 정하고 매주 잰다", en: "Tracking one core metric weekly" },
    { id: "retained", ko: "다시 돌아온 사용자 또는 돈을 낸 사용자가 있다", en: "At least one retained or paying user" },
  ],
  grow: [],
};
const STRICT_AUTO = new Set(["personalPaths", "privateIPs", "secrets"]);
export function gate(root, stage, { lang = resolveLang() } = {}) {
  const l = resolveLang(lang);
  const s = load(root);
  const st = stage || s.stage;
  const c = check(root, { lang: l });
  const byId = Object.fromEntries(c.items.map((i) => [i.id, i]));
  const ticks = s.gates?.[st] || {};
  const items = (GATES[st] || []).map((g) => {
    const label = l === "ko" ? g.ko : g.en;
    if (g.auto) {
      const it = byId[g.auto];
      const passed = !!it && it.status !== "fail" && !(STRICT_AUTO.has(g.auto) && it.status === "warn");
      return { id: g.id, label, auto: g.auto, passed, detail: it?.detail || (l === "ko" ? "확인 불가" : "unavailable") };
    }
    const tk = ticks[g.id];
    return {
      id: g.id,
      label,
      passed: !!tk,
      detail: tk
        ? `${tk.evidence} (${tk.at.slice(0, 10)})`
        : (l === "ko" ? `근거 필요: open-adhd gate tick ${g.id} --evidence "..."` : `Evidence needed: open-adhd gate tick ${g.id} --evidence "..."`),
    };
  });
  return { stage: st, items, passed: items.every((i) => i.passed) };
}
export function gateTick(root, id, evidence, stage) {
  if (!evidence || evidence.trim().length < 4) throw new Error(t("evidenceRequired"));
  const s = load(root);
  const st = stage || s.stage;
  if (!(GATES[st] || []).some((g) => g.id === id && !g.auto)) throw new Error(t("gateItemMissing", { id, stage: st }));
  s.gates = s.gates || {};
  s.gates[st] = s.gates[st] || {};
  s.gates[st][id] = { evidence, at: ts() };
  save(root, s);
}
export function stageNext(root, { force = false, why = "" } = {}) {
  const s = load(root);
  const i = STAGES.indexOf(s.stage);
  if (i < 0) throw new Error(t("stageStopped", { stage: stageLabel(s.stage) }));
  if (i >= STAGES.length - 1) throw new Error(t("stageLast"));
  const g = gate(root);
  if (!g.passed && !force) {
    const miss = g.items.filter((x) => !x.passed).map((x) => `- ${x.label}: ${x.detail}`).join("\n");
    throw new Error(t("gateBlocked", { miss }));
  }
  if (!g.passed) {
    if (!why) throw new Error(t("forceWhyRequired"));
    decide(root, { question: `Override ${s.stage} gate`, options: ["wait", "override"], chose: "override", why, undo: "open-adhd set stage " + s.stage, missing: g.items.filter((x) => !x.passed).map((x) => x.id) });
  }
  s.stage = STAGES[i + 1];
  save(root, s);
  return s.stage;
}

// ---------- tool-call policy (shared by all 6 adapters) ----------
const SHELL_TOOLS = /^(bash|shell|powershell|monitor|exec|exec_command|run_terminal_cmd|terminal|run_command)$/i;
const WRITE_TOOLS = /^(write|edit|multiedit|create|notebookedit|str_replace|str_replace_editor|write_file|edit_file|write_to_file|replace_file_content|multi_replace_file_content)$/i;
const PATCH_TOOLS = /^(apply_patch|patch)$/i;
const HEAVY = [
  /\bghidra\b|analyzeHeadless|--provider\s+ghidra/i,
  /\bxcodebuild\b(?!.*-list)/,
  /\bcargo\s+build\b.*--release/,
  /\bdocker\s+(build|buildx\s+build|compose\s+up\s+--build)\b/,
  /\b(next|vite|turbo|nx)\s+build\b/,
  /\b(pnpm|npm|yarn|bun)\s+(run\s+)?(build|test:all|e2e)\b/,
  /\bplaywright\s+test\b(?!.*--grep)/,
  /\b(npm|pnpm)\s+(ci|install)\b/,
  /\bswift\s+build\b.*-c\s+release/,
];
const DESTRUCTIVE = [
  { what: "rm -rf", re: /^\s*(sudo\s+)?rm\s+(-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*|-[a-zA-Z]*f[a-zA-Z]*r[a-zA-Z]*|-r\s+-f|-f\s+-r|--recursive\s+--force|--force\s+--recursive)\s+(.+)$/, target: (m) => m[3] },
  { what: "find -delete", re: /^\s*find\s+(\S+).*\s-delete\b/, target: (m) => m[1] },
  { what: "xargs rm", re: /\bxargs\b.*\brm\b/, target: () => "" },
  { what: "force push", re: /^\s*git\s+push\b(?!.*--force-with-lease)(?=.*(\s--force\b|\s-f\b|\s\+[\w./-]+|\s--mirror\b)).*$/, target: (m) => pushRefs(m[0]) },
  { what: "delete remote branch", re: /^\s*git\s+push\b.*(\s--delete\b|\s-d\b|\s:[\w./-]+).*$/, target: (m) => pushRefs(m[0]) },
  { what: "git reset --hard", re: /^\s*git\s+reset\s+--hard\b(.*)$/, target: (m) => m[1] },
  { what: "git clean -f", re: /^\s*git\s+clean\s+-[a-zA-Z]*f/, target: () => "" },
  { what: "git branch -D", re: /^\s*git\s+branch\s+(-D|--delete\s+--force)\s+(.+)$/, target: (m) => m[2] },
  { what: "DB drop/truncate", re: /\b(drop\s+(table|database|schema)|truncate\s+table)\b/i, target: () => "" },
  { what: "disk overwrite", re: /^\s*(sudo\s+)?dd\b(?=.*\bof=\/dev\/)/, target: () => "/dev" },
  { what: "infra destroy", re: /\b(terraform|tofu|pulumi)\s+destroy\b|\bkubectl\s+delete\s+(ns|namespace)\b/, target: () => "" },
];
function pushRefs(seg) { return seg.replace(/^\s*git\s+push\s*/, "").split(/\s+/).filter((x) => x && !x.startsWith("-")).join(" "); }
const PULL_PROMPT = /(끌린다|끌려|잠깐|이거 (해볼까|써볼까|넣을까|도입)|새로 (만들|시작)|설치해 ?(볼까|줘)|도입(해|할까)|let'?s try|should (i|we) (try|add|use)|new (tool|app|skill|plugin|idea))/i;
const INSTALL_CMD = /\b(brew\s+(install|tap)|npm\s+(i|install)\s+-g|pnpm\s+add\s+-g|bun\s+add\s+-g|pipx?\s+install|cargo\s+install|gh\s+skill\s+install|claude\s+plugin\s+install|mas\s+install)\b/;
export function looksLikePull(prompt = "") {
  const p = String(prompt);
  return PULL_PROMPT.test(p) || (/https?:\/\//.test(p) && /(써|도입|설치|넣|만들|해볼|try|add|use)/i.test(p));
}
const KILL_SWITCH_TOUCH = /(\.openadhd\/off\b|OPENADHD_OFF\s*=\s*1)/;
const CONFIRM = /#\s*open-adhd:confirmed\s+(.+)$/;

export function segments(cmd) {
  const m = cmd.match(CONFIRM);
  const body = m ? cmd.slice(0, m.index) : cmd;
  return { confirmed: m ? m[1].trim() : "", parts: body.split(/\s*(?:&&|\|\||;|\||\n)\s*/).filter((x) => x.trim()) };
}
function expandHome(p) { return p.replace(/^~(?=\/|$)/, os.homedir()).replace(/^\$HOME(?=\/|$)/, os.homedir()).replace(/^\$\{HOME\}(?=\/|$)/, os.homedir()); }
function forbiddenTarget(targetStr, cwd, root, allowDot = false) {
  const base = root || gitRoot(cwd) || cwd;
  for (const raw of targetStr.split(/\s+/).filter((t_) => t_ && !t_.startsWith("-"))) {
    const tok = raw.replace(/^["']|["']$/g, "");
    if (allowDot && (tok === "." || tok === "./")) continue;
    if (/^(\/|~|\$HOME|\$\{HOME\}|\*|\.\.?\/?\*?)$/.test(tok)) return tok;
    if (/[$`]/.test(tok) && !/^\$(HOME|\{HOME\})\//.test(tok)) return tok;
    const abs = path.resolve(cwd, expandHome(tok));
    if (abs === os.homedir() || abs === "/" || path.relative(base, abs).startsWith("..")) return tok;
  }
  return "";
}
function gitRoot(cwd) {
  try { return execFileSync("git", ["-C", cwd, "rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || null; } catch { return null; }
}
function commandOf(input) {
  if (!input || typeof input !== "object") return "";
  const c = input.command ?? input.CommandLine ?? input.cmd ?? input.script;
  return Array.isArray(c) ? c.join(" ") : typeof c === "string" ? c : "";
}
export function patchPaths(text) {
  const out = [];
  for (const m of String(text).matchAll(/^\*\*\* (Add|Update|Delete) File: (.+)$/gm)) out.push({ path: m[2].trim(), kind: m[1].toLowerCase() });
  for (const m of String(text).matchAll(/^\*\*\* Move to: (.+)$/gm)) out.push({ path: m[1].trim(), kind: "add" });
  for (const m of String(text).matchAll(/^\+\+\+ (?:b\/)?(.+)$/gm)) if (m[1] !== "/dev/null") out.push({ path: m[1].trim(), kind: "update" });
  for (const m of String(text).matchAll(/^\[([^\]\n]+)#[0-9A-Fa-f]{4}\]/gm)) out.push({ path: m[1].trim(), kind: "update" });
  return out;
}
function writeTargets(tool, input) {
  if (!input || typeof input !== "object") return [];
  if (PATCH_TOOLS.test(tool)) return patchPaths(input.patchText ?? input.patch ?? input.input ?? input.command ?? "");
  if (tool === "edit" && typeof input.input === "string" && /^\[[^\]\n]+#[0-9A-Fa-f]{4}\]/m.test(input.input)) return patchPaths(input.input);
  if (WRITE_TOOLS.test(tool)) {
    const p = input.file_path ?? input.filePath ?? input.path ?? input.Path ?? input.target_file ?? input.TargetFile ?? input.notebook_path;
    return p ? [{ path: String(p), kind: "write" }] : [];
  }
  return [];
}
function globToRe(g) {
  const esc = g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\u0000/g, ".*");
  return new RegExp("^" + esc + (g.endsWith("/") ? ".*" : "(/.*)?") + "$");
}
export function matchPaths(files = [], globs = []) {
  const res = globs.map((g) => globToRe(String(g)));
  const inside = [];
  const outside = [];
  for (const f of files) {
    const norm = String(f).replace(/^\.\//, "");
    if (!res.length || res.some((re) => re.test(norm))) inside.push(norm);
    else outside.push(norm);
  }
  return { inside, outside };
}
function insideBets(rel, bets) {
  const pats = bets.flatMap((b) => b.paths || []);
  if (!pats.length) return null;
  return pats.some((p) => globToRe(p).test(rel));
}
const ALWAYS_OK = /^(\.openadhd\/(?!off)|docs?\/|README|CHANGELOG|AGENTS\.md|CLAUDE\.md|\.github\/)/i;

function logEvent(root, ev) {
  try { if (root) appendJsonl(kpath(root, path.join("runtime", "events.jsonl")), { at: ts(), ...ev }); } catch {}
}
function updateSession(root, fn) {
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
function queueNudge(root, msg) {
  try {
    if (!root || !msg) return;
    const f = kpath(root, path.join("runtime", "pending_nudge.json"));
    const list = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : [];
    if (!list.includes(msg)) list.push(msg);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(list.slice(-3)));
  } catch {}
}
function drainNudges(root) {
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
function warnedRecently(root, key) {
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

function heavyLockDir() { return path.join(os.homedir(), ".openadhd", "heavy.lock.d"); }
function procStart(pid) {
  try { return execFileSync("ps", ["-p", String(pid), "-o", "lstart="], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; }
}
export function liveHeavy() {
  try {
    const info = JSON.parse(fs.readFileSync(path.join(heavyLockDir(), "owner.json"), "utf8"));
    if (info.start && procStart(info.pid) === info.start) return info;
    fs.rmSync(heavyLockDir(), { recursive: true, force: true });
  } catch {}
  return null;
}
export function runningHeavy(selfPid = process.pid) {
  const lock = liveHeavy();
  if (lock) return { pid: lock.pid, cmd: lock.cmd, at: lock.at };
  try {
    const ps = execFileSync("ps", ["-Ao", "pid=,ppid=,command="], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 16 << 20 });
    for (const l of ps.split("\n")) {
      const m = l.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/);
      if (!m || Number(m[1]) === selfPid || Number(m[2]) === selfPid) continue;
      if (/openadhd(\.mjs)?\s+(hook|check)/.test(m[3])) continue;
      if (HEAVY.some((re) => re.test(m[3]))) return { pid: Number(m[1]), cmd: m[3].slice(0, 120), at: "running" };
    }
  } catch {}
  return null;
}

/** Record PostToolUse execution outcome for adaptive failure-loop & marathon-rot tracking. Never throws. */
export function recordToolResult({ tool = "", input = {}, error = "", cwd = process.cwd() } = {}) {
  try {
    const root = findRoot(cwd);
    if (!root || isOff(root)) return {};
    const tName = String(tool);
    const cmd = SHELL_TOOLS.test(tName) ? commandOf(input) : "";
    const hasError = !!error && String(error).trim().length > 0;

    let loopWarn = "";
    updateSession(root, (ses) => {
      ses.toolCallsSinceCommit = (Number(ses.toolCallsSinceCommit) || 0) + 1;
      if (cmd && /\bgit\s+commit\b/.test(cmd) && !hasError) {
        ses.toolCallsSinceCommit = 0;
      }
      if (cmd) {
        const sig = normalizeCommandSig(cmd) || tName;
        if (hasError) {
          const prev = ses.failureStreak || { sig: "", count: 0 };
          const count = prev.sig === sig ? prev.count + 1 : 1;
          ses.failureStreak = { sig, count, lastAt: ts() };
          logEvent(root, { rule: "tool-failure", tool: tName, sig, count });
          if (count >= 3) loopWarn = t("failureLoopWarn", { sig, count });
        } else {
          if (ses.failureStreak?.count) logEvent(root, { rule: "tool-success", tool: tName, sig });
          ses.failureStreak = { sig: "", count: 0, lastAt: ts() };
        }
      }
    });
    return loopWarn ? { warn: loopWarn } : {};
  } catch {
    return {};
  }
}

/** Returns { block?: string, warn?: string } for one tool call. Never throws.
 * Pass `blocksOnly: true` in PreToolUse so soft warnings are not consumed before PostToolUse. */
export function evaluateToolCall({ tool = "", input = {}, cwd = process.cwd(), blocksOnly = false } = {}) {
  try {
    const root = findRoot(cwd);
    if (isOff(root)) return {};
    const tName = String(tool);
    const isPatch = PATCH_TOOLS.test(tName);
    const cmd = !isPatch && (SHELL_TOOLS.test(tName) || !WRITE_TOOLS.test(tName)) ? commandOf(input) : "";
    if (cmd) {
      if (KILL_SWITCH_TOUCH.test(cmd)) {
        logEvent(root, { rule: "killswitch", tool: tName });
        return { block: t("killSwitchBlock") };
      }
      const { confirmed, parts } = segments(cmd);
      for (const seg of parts) {
        const hit = DESTRUCTIVE.map((d) => ({ d, m: seg.match(d.re) })).find((x) => x.m);
        if (!hit) continue;
        const target = (hit.d.target(hit.m) || "").trim();
        if (/^rm|find/.test(hit.d.what) || hit.d.what === "xargs rm") {
          const bad = target ? forbiddenTarget(target, cwd, root, hit.d.what === "find -delete") : "";
          if (bad) {
            logEvent(root, { rule: "forbidden-delete", target: bad });
            return { block: t("forbiddenDeleteBlock", { target: bad }) };
          }
        }
        const ok = confirmed && (target ? target.split(/\s+/).filter((x) => x && !x.startsWith("-")).every((x) => confirmed.includes(x.replace(/^["']|["']$/g, ""))) : confirmed.length >= 3);
        if (!ok) {
          logEvent(root, { rule: "irreversible", what: hit.d.what });
          return { block: t("irreversibleBlock", { what: hit.d.what, target: target || "<target>" }) };
        }
      }
      const READ_ONLY_HEAD = /^\s*(sudo\s+)?(grep|rg|pgrep|pkill|ps|ls|cat|echo|printf|head|tail|sed|awk|which|man|wc|less|kill)\b/;
      const heavySeg = segments(cmd).parts.some((seg) => !READ_ONLY_HEAD.test(seg) && HEAVY.some((re) => re.test(seg)));
      if (heavySeg && !/\bopen-?adhd(\.mjs)?["']?\s+heavy\s+run\b/.test(cmd)) {
        const live = runningHeavy();
        if (live) {
          logEvent(root, { rule: "heavy-block" });
          return { block: t("heavyBlock", { pid: live.pid, cmd: String(live.cmd).slice(0, 80) }) };
        }
        if (!blocksOnly && root && !warnedRecently(root, "heavy")) return { warn: t("heavyWarn") };
      }
      if (!blocksOnly && INSTALL_CMD.test(cmd) && root && !warnedRecently(root, "install:" + cmd.slice(0, 60))) {
        logEvent(root, { rule: "install-pull" });
        return { warn: t("installWarn", { now: nowThing(root) || t("none") }) };
      }
      return {};
    }
    const targets = writeTargets(tName, input);
    if (!targets.length) return {};
    for (const w of targets) {
      const abs = path.resolve(cwd, expandHome(w.path));
      if (/(^|\/)\.openadhd\/off$/.test(abs) || abs === path.join(os.homedir(), ".openadhd", "off")) {
        logEvent(root, { rule: "killswitch", tool: tName });
        return { block: t("killSwitchBlock") };
      }
    }
    if (!root) return {};
    const s = load(root);
    const active = s.bets.filter((b) => b.status === "active");
    const outside = [];
    for (const w of targets) {
      const abs = path.resolve(cwd, expandHome(w.path));
      const rel = path.relative(root, abs);
      if (rel.startsWith("..") || ALWAYS_OK.test(rel)) continue;
      const inside = insideBets(rel, active);
      const isNew = w.kind === "add" || (w.kind === "write" && !fs.existsSync(abs));
      if (s.stage === "ship" && s.freezeInShip && inside === false && isNew) {
        logEvent(root, { rule: "ship-freeze", path: rel });
        return { block: t("shipFreezeBlock", { rel }) };
      }
      if (blocksOnly) continue;
      if (inside === false) outside.push(rel);
      if (inside === null && STAGES.indexOf(s.stage) <= 1 && !active.length && !warnedRecently(root, "nobet")) {
        return { warn: t("noBetWarn") };
      }
    }
    if (blocksOnly) return {};
    const fresh = outside.filter((rel) => !warnedRecently(root, "scope:" + rel));
    if (fresh.length) {
      logEvent(root, { rule: "scope-warn", paths: fresh });
      return { warn: t("scopeWarn", { paths: fresh.slice(0, 3).join(", "), bets: active.map((b) => b.id).join(", ") }) };
    }
    return {};
  } catch (e) {
    try { logEvent(findRoot(cwd), { rule: "guard-error", message: String(e && e.message).slice(0, 200) }); } catch {}
    return {};
  }
}

export function stopReminders(cwd = process.cwd()) {
  try {
    const root = findRoot(cwd);
    if (!root || isOff(root)) return "";
    const out = [];
    const s = load(root);
    const dirty = lines(git(root, ["status", "--porcelain"])).length;
    if (dirty > 50) out.push(t("stopDirty", { n: dirty }));
    if (!s.northStar?.sentence) out.push(t("stopNoNorth"));
    const overdue = s.bets.filter((b) => b.status === "active" && b.due && new Date(b.due) < new Date());
    if (overdue.length) out.push(t("stopOverdue", { ids: overdue.map((b) => b.id).join(", ") }));
    if (!nowThing(root)) out.push(t("stopNoNow"));
    if (["prove", "ship"].includes(s.stage) && daysSinceDemo(root) > 7) out.push(t("stopNoDemo"));
    return out.length ? "[open-adhd] " + out.join(" ") : "";
  } catch {
    return "";
  }
}

// ---------- hook protocol: Claude Code & Codex ----------
function readStdin() {
  try { return JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { return {}; }
}
export function hookResponse(event, payload = {}) {
  const cwd = payload.cwd || process.cwd();
  const root = findRoot(cwd);
  if (isOff(root)) return null;
  if (event === "SessionStart" || event === "UserPromptSubmit") {
    if (!root) return null;
    const f = kpath(root, path.join("runtime", "compass.seen"));
    const h = compassHash(root);
    let seen = "";
    try { seen = fs.readFileSync(f, "utf8"); } catch {}
    const isPull = event === "UserPromptSubmit" && looksLikePull(payload.prompt);
    if (isPull) logEvent(root, { rule: "pull-prompt" });
    const pullNote = isPull ? t("pullNote", { now: nowThing(root) || t("none") }) : "";
    if (event === "UserPromptSubmit" && seen === h) return pullNote ? { hookSpecificOutput: { hookEventName: event, additionalContext: pullNote } } : null;
    try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, h); } catch {}
    return { hookSpecificOutput: { hookEventName: event, additionalContext: compass(root) + (pullNote ? "\n" + pullNote : "") } };
  }
  if (event === "PreToolUse") {
    const v = evaluateToolCall({ tool: payload.tool_name, input: payload.tool_input, cwd, blocksOnly: true });
    if (v.block) return { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: v.block } };
    return null;
  }
  if (event === "PostToolUse") {
    const v = evaluateToolCall({ tool: payload.tool_name, input: payload.tool_input, cwd });
    const err = payload.error || (payload.tool_response?.is_error ? String(payload.tool_response.content || "error") : "");
    const r = recordToolResult({ tool: payload.tool_name, input: payload.tool_input, error: err, cwd });
    const notes = [v.warn, r.warn].filter(Boolean).join("\n");
    if (notes) return { hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: notes } };
    return null;
  }
  if (event === "Stop") {
    if (payload.stop_hook_active) return null;
    const m = stopReminders(cwd);
    return m ? { systemMessage: m } : null;
  }
  return null;
}

// ---------- hook protocol: Antigravity (camelCase protojson) ----------
export function hookResponseAgy(event, payload = {}) {
  const cwd = payload.cwd || (Array.isArray(payload.workspacePaths) && payload.workspacePaths[0]) || process.cwd();
  const root = findRoot(cwd);
  if (isOff(root)) return event === "PreToolUse" ? { decision: "allow" } : {};

  if (event === "SessionStart") {
    if (!root) return {};
    const f = kpath(root, path.join("runtime", "compass.seen"));
    const h = compassHash(root);
    try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, h); } catch {}
    return { injectSteps: [{ systemMessage: { systemMessage: compass(root) } }] };
  }
  if (event === "PreInvocation") {
    if (!root) return {};
    const msgs = [];
    const f = kpath(root, path.join("runtime", "compass.seen"));
    const h = compassHash(root);
    let seen = "";
    try { seen = fs.readFileSync(f, "utf8"); } catch {}
    if (seen !== h) {
      try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, h); } catch {}
      msgs.push(compass(root));
    }
    const isFirstInvocation = payload.invocationNum === undefined || Number(payload.invocationNum) <= 1;
    if (isFirstInvocation && looksLikePull(payload.lastUserInput)) {
      const pullKey = `${payload.conversationId || ""}:${String(payload.lastUserInput || "").trim()}`;
      let duplicate = false;
      updateSession(root, (ses) => {
        if (ses.lastPullKey === pullKey) duplicate = true;
        else ses.lastPullKey = pullKey;
      });
      if (!duplicate) {
        logEvent(root, { rule: "pull-prompt" });
        msgs.push(t("pullNote", { now: nowThing(root) || t("none") }));
      }
    }
    const nudges = drainNudges(root);
    for (const n of nudges) msgs.push(n);
    if (!msgs.length) return {};
    return { injectSteps: [{ systemMessage: { systemMessage: msgs.join("\n") } }] };
  }
  if (event === "PreToolUse") {
    const tc = payload.toolCall || {};
    const v = evaluateToolCall({ tool: tc.name, input: tc.args || {}, cwd, blocksOnly: true });
    if (v.block) return { decision: "deny", reason: v.block };
    return { decision: "allow" };
  }
  if (event === "PostToolUse") {
    // AGY PostToolUse only supports overwriteResult (replaces stdout), so never overwrite normal output.
    // Record warnings/failure streaks and queue them for the next PreInvocation instead.
    const tc = payload.toolCall || {};
    const v = evaluateToolCall({ tool: tc.name, input: tc.args || {}, cwd });
    const r = recordToolResult({ tool: tc.name, input: tc.args || {}, error: payload.error || "", cwd });
    if (root && v.warn) queueNudge(root, v.warn);
    if (root && r.warn) queueNudge(root, r.warn);
    return {};
  }
  if (event === "Stop") {
    // AGY Stop only supports decision:"continue" (forces an extra turn). Never burn turns on soft reminders.
    if (payload.continuationActive) return {};
    const m = stopReminders(cwd);
    if (root && m) queueNudge(root, m);
    return {};
  }
  return {};
}

// ---------- heavy run (queues instead of refusing) ----------
function sleep(ms) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }
function heavyRun(argv, waitSec = 3600) {
  const dir = heavyLockDir();
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const deadline = Date.now() + waitSec * 1000;
  let told = false;
  for (;;) {
    liveHeavy();
    try { fs.mkdirSync(dir); break; } catch {}
    if (Date.now() > deadline) { console.error(t("heavyTimeout")); return 75; }
    if (!told) { const l = liveHeavy(); console.error(t("heavyQueued", { owner: l ? `pid ${l.pid} ${l.cmd}` : "other job" })); told = true; }
    sleep(3000);
  }
  fs.writeFileSync(path.join(dir, "owner.json"), JSON.stringify({ pid: process.pid, start: procStart(process.pid), cmd: argv.join(" "), at: ts() }));
  try {
    execFileSync(argv[0], argv.slice(1), { stdio: "inherit" });
    return 0;
  } catch (e) {
    return typeof e.status === "number" ? e.status : 1;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ---------- CLI ----------
function flag(args, name, def = undefined) {
  const i = args.indexOf("--" + name);
  if (i < 0) return def;
  const v = args[i + 1];
  args.splice(i, v && !v.startsWith("--") ? 2 : 1);
  return v && !v.startsWith("--") ? v : true;
}
const ICON = { ok: "✅", warn: "⚠️ ", fail: "❌" };
function need(root) {
  if (!root) { console.error(t("noStateErr")); process.exit(2); }
  return root;
}
const str = (v) => (typeof v === "string" ? v : "");

export function main(argv = process.argv.slice(2)) {
  const args = [...argv];
  const cmd = args.shift();
  const cwd = process.cwd();
  const lang = resolveLang();
  const ko = lang === "ko";
  try {
    switch (cmd) {
      case "init": {
        const r = init(cwd, { name: str(flag(args, "name")) });
        if (flag(args, "json")) console.log(JSON.stringify(r, null, 2));
        else console.log(r.created
          ? (ko ? `openadhd를 시작했습니다: ${r.root}/.openadhd/\n다음: /open-adhd:aim으로 누구·고통·약속을 정하세요.` : `Initialized open-adhd: ${r.root}/.openadhd/\nNext: run /open-adhd:aim to set target user, pain, and promise.`)
          : (ko ? `이미 있습니다: ${r.root}/.openadhd/` : `Already initialized: ${r.root}/.openadhd/`));
        return 0;
      }
      case "status":
      case "compass": {
        const root = need(findRoot(cwd));
        if (flag(args, "json")) console.log(JSON.stringify(statusSnapshot(root, { includePatterns: true }), null, 2));
        else console.log(compass(root));
        return 0;
      }
      case "patterns": {
        const root = need(findRoot(cwd));
        const p = analyzePatterns(root, { lang });
        if (flag(args, "json")) { console.log(JSON.stringify(p, null, 2)); return 0; }
        console.log(`open-adhd patterns · mode: ${p.mode} · signals: ${p.signals.length}`);
        if (!p.signals.length) console.log(ko ? "✅ 감지된 주의 패턴 없음" : "✅ No active warning patterns detected.");
        for (const sig of p.signals) console.log(`- [${sig.severity}] ${sig.id}: ${sig.short} → ${sig.action}`);
        console.log(`rhythm: NOW done ${p.rhythm.nowDone14d}/${p.rhythm.nowDone14d + p.rhythm.nowNot14d} (14d) · pulls 24h=${p.rhythm.pulls24h} · dirty=${p.rhythm.dirtyFiles} · NOT NOW=${p.rhythm.notnowCount}`);
        return 0;
      }
      case "set": {
        const root = need(findRoot(cwd));
        const key = args.shift(); const val = args.join(" ");
        const s = load(root);
        if (key === "north") s.northStar.sentence = val;
        else if (["who", "pain", "promise"].includes(key)) s.northStar[key] = val;
        else if (key === "nongoal") s.nonGoals.push(val);
        else if (key === "channel") s.channel = val;
        else if (key === "budget") s.budget = Math.max(1, Number(val) || DEFAULT_BUDGET);
        else if (key === "stage") { if (![...STAGES, "stopped"].includes(val)) throw new Error("stage: " + STAGES.join(", ")); decide(root, { question: "direct stage change", chose: val, why: "open-adhd set stage", from: s.stage }); s.stage = val; }
        else if (key === "freeze") s.freezeInShip = val !== "off";
        else throw new Error("set north|who|pain|promise|nongoal|channel|budget|stage|freeze <value>");
        save(root, s);
        console.log(ko ? "저장했습니다." : "Saved.");
        return 0;
      }
      case "bet": {
        const root = need(findRoot(cwd));
        const asJson = !!flag(args, "json");
        const sub = args.shift();
        if (sub === "add") {
          const paths = str(flag(args, "paths", "")).split(",").map((x) => x.trim()).filter(Boolean);
          const weeks = Number(flag(args, "weeks", DEFAULT_BET_WEEKS)) || DEFAULT_BET_WEEKS;
          const id = betAdd(root, args.join(" "), paths, weeks);
          const b = load(root).bets.find((x) => x.id === id);
          if (asJson) console.log(JSON.stringify(b, null, 2));
          else console.log(b.status === "active"
            ? (ko ? `내기 ${id} 시작 · 기한 ${b.due.slice(0, 10)} (${weeks}주). 기한이 지나면 연장보다 좁히거나 접기.` : `Started bet ${id} · due ${b.due.slice(0, 10)} (${weeks}w). Narrow or drop if overdue.`)
            : (ko ? `내기 ${id}는 대기열에 들어갔습니다 (진행 중인 내기를 끝내면 자동 시작).` : `Queued bet ${id} (auto-starts when active bet finishes).`));
        } else if (sub === "done" || sub === "drop") {
          const next = betDone(root, args[0], sub === "done" ? "done" : "dropped");
          if (asJson) console.log(JSON.stringify({ id: args[0], status: sub === "done" ? "done" : "dropped", nextActive: next }, null, 2));
          else console.log(`${args[0]}: ${sub === "done" ? (ko ? "끝" : "done") : (ko ? "접음" : "dropped")}${next ? (ko ? ` · 대기 중이던 ${next} 시작` : ` · started queued ${next}`) : ""}`);
        } else {
          const bets = load(root).bets;
          if (asJson) console.log(JSON.stringify(bets, null, 2));
          else for (const b of bets) console.log(`${b.id}\t${b.status}\t${b.title}\t${(b.paths || []).join(",")}\t${b.due ? b.due.slice(0, 10) : ""}`);
        }
        return 0;
      }
      case "decide": {
        const root = need(findRoot(cwd));
        const options = str(flag(args, "options", "")).split("|").filter(Boolean);
        const chose = str(flag(args, "chose")); const why = str(flag(args, "why")); const undo = str(flag(args, "undo", ""));
        if (!chose || !why) throw new Error('open-adhd decide "<question>" --options "A|B" --chose A --why "<reason>" [--undo "<how to undo>"]');
        decide(root, { question: args.join(" "), options, chose, why, undo });
        console.log(ko ? "결정 영수증을 남겼습니다: .openadhd/decisions.jsonl" : "Decision receipt recorded: .openadhd/decisions.jsonl");
        return 0;
      }
      case "verdict": {
        const root = need(findRoot(cwd));
        const why = str(flag(args, "why"));
        const st = verdict(root, args[0], why);
        console.log(ko
          ? ({ continue: "계속합니다.", narrow: "좁힙니다. 내기를 더 작게 다시 적으세요.", pivot: "방향을 바꿉니다. 0단계(정하기)로 돌아갔습니다.", stop: "멈췄습니다. 접는 것도 진전입니다 — 배운 것을 남기세요." }[args[0]] + ` (단계: ${st})`)
          : `Verdict recorded: ${args[0]} (stage: ${st})`);
        return 0;
      }
      case "lesson": {
        const root = need(findRoot(cwd));
        const rule = str(flag(args, "rule"));
        const n = lesson(root, args.join(" "), rule);
        console.log(ko ? `교훈 ${n}개째. AGENTS.md의 open-adhd lessons 블록에 반영했습니다.` : `Lesson #${n} recorded in AGENTS.md open-adhd lessons block.`);
        return 0;
      }
      case "now": {
        const root = need(findRoot(cwd));
        const asJson = !!flag(args, "json");
        if (args[0] === "done" || args[0] === "not") {
          const out = str(flag(args, "output", ""));
          closeNow(root, args[0] === "done", out);
          if (asJson) console.log(JSON.stringify({ closed: true, did: args[0] === "done", output: out }, null, 2));
          else console.log(args[0] === "done"
            ? (ko ? "끝. 낸 것까지 적었으면 한 바퀴." : "Closed NOW as done.")
            : (ko ? "안 했다 — 사실대로 적었습니다. 다음 NOW 하나만." : "Closed NOW honestly as not done. Pick one next NOW."));
        } else if (args.length) {
          const thing = args.join(" ");
          setNow(root, thing);
          if (asJson) console.log(JSON.stringify({ now: thing }, null, 2));
          else console.log(ko ? `NOW: ${thing}. 끝나면 open-adhd now done --output "<낸 것>"` : `NOW: ${thing}. Close with open-adhd now done --output "<artifact>"`);
        } else {
          const cur = nowThing(root);
          if (asJson) console.log(JSON.stringify({ now: cur || null }, null, 2));
          else console.log(cur || (ko ? "NOW 없음" : "No active NOW"));
        }
        return 0;
      }
      case "notnow": {
        const root = need(findRoot(cwd));
        notNow(root, args.join(" "));
        console.log(ko ? `NOT NOW에 적었습니다. NOW로 돌아가세요: ${nowThing(root) || "(없음)"}` : `Parked in NOT NOW. Return to NOW: ${nowThing(root) || "(none)"}`);
        return 0;
      }
      case "triage": {
        const root = need(findRoot(cwd));
        const v = str(flag(args, "verdict")); const why = str(flag(args, "why", ""));
        triage(root, args.join(" "), v, why);
        console.log(ko
          ? `판정: ${verdictLabel(v, "ko")}. ${v === "now" ? "NOW가 바뀌었습니다. 가장 작은 판으로만." : "NOW로 돌아가세요: " + (nowThing(root) || "(없음)")}`
          : `Verdict: ${verdictLabel(v, "en")}. ${v === "now" ? "NOW updated — keep it to the thinnest slice." : "Return to NOW: " + (nowThing(root) || "(none)")}`);
        return 0;
      }
      case "demo": {
        const root = need(findRoot(cwd));
        demo(root, args.join(" "));
        console.log(ko ? "데모를 남겼습니다. 눈에 보이는 진전이 다음 일을 끌고 갑니다." : "Demo recorded. Visible progress pulls the next step forward.");
        return 0;
      }
      case "check": {
        const root = findRoot(cwd) || gitRoot(cwd) || cwd;
        const r = check(root);
        if (flag(args, "json")) { console.log(JSON.stringify(r, null, 2)); return 0; }
        console.log(`open-adhd check · ${root} · ${r.score}/100`);
        for (const i of r.items) console.log(`${ICON[i.status]} ${i.label}${i.detail ? " — " + i.detail : ""}`);
        return 0;
      }
      case "gate": {
        const root = need(findRoot(cwd));
        const asJson = !!flag(args, "json");
        if (args[0] === "tick") {
          gateTick(root, args[1], str(flag(args, "evidence")));
          console.log(ko ? `${args[1]}: 근거와 함께 체크했습니다.` : `${args[1]}: checked with evidence.`);
          return 0;
        }
        const g = gate(root, str(flag(args, "stage")) || undefined);
        if (asJson) { console.log(JSON.stringify(g, null, 2)); return 0; }
        console.log(`gate · ${g.stage} (${stageLabel(g.stage)}) · ${g.passed ? (ko ? "통과" : "passed") : (ko ? "아직" : "pending")}`);
        for (const i of g.items) console.log(`${i.passed ? "✅" : "⬜"} ${i.label}${i.auto ? " [auto]" : (ko ? " [근거]" : " [evidence]")} — ${i.detail}`);
        return 0;
      }
      case "stage": {
        const root = need(findRoot(cwd));
        if (args[0] !== "next") throw new Error('open-adhd stage next [--force --why "..."]');
        const force = !!flag(args, "force");
        console.log(`${ko ? "다음 단계" : "Next stage"}: ${stageNext(root, { force, why: str(flag(args, "why", "")) })}`);
        return 0;
      }
      case "heavy": {
        if (args[0] !== "run") throw new Error("open-adhd heavy run [--wait sec] -- <cmd>");
        const wait = Number(flag(args, "wait", 3600)) || 3600;
        const rest = args.indexOf("--") >= 0 ? args.slice(args.indexOf("--") + 1) : [];
        if (!rest.length) throw new Error("open-adhd heavy run -- <cmd>");
        return heavyRun(rest, wait);
      }
      case "stats": {
        const root = need(findRoot(cwd));
        const ev = readJsonl(kpath(root, path.join("runtime", "events.jsonl")));
        const by = {};
        for (const e of ev) by[e.rule] = (by[e.rule] || 0) + 1;
        if (flag(args, "json")) { console.log(JSON.stringify({ total: ev.length, byRule: by }, null, 2)); return 0; }
        console.log(Object.keys(by).length ? Object.entries(by).map(([k, v]) => `${k}\t${v}`).join("\n") : (ko ? "아직 기록 없음" : "No events yet"));
        return 0;
      }
      case "hook": {
        const format = str(flag(args, "format", "claude")).toLowerCase();
        const event = args.shift();
        let out = null;
        try {
          out = format === "agy" ? hookResponseAgy(event, readStdin()) : hookResponse(event, readStdin());
        } catch {
          out = format === "agy" ? (event === "PreToolUse" ? { decision: "allow" } : {}) : null;
        }
        if (out) process.stdout.write(JSON.stringify(out));
        return 0;
      }
      case "version":
      case "--version":
        console.log(VERSION);
        return 0;
      default:
        console.log(`open-adhd ${VERSION} — Aim · Decide · Hold · Deliver
  open-adhd init [--json]
  open-adhd status [--json]
  open-adhd patterns [--json]
  open-adhd now "<one thing>" | now done|not [--output "<artifact>"] [--json]
  open-adhd notnow "<parked idea>"
  open-adhd triage "<pull>" --verdict now|notnow|never --why "..."
  open-adhd set north|who|pain|promise|nongoal|channel|budget|stage|freeze <val>
  open-adhd bet add "<title>" --paths "src/a/**" [--weeks 2] | done|drop <id> [--json]
  open-adhd decide "<question>" --options "A|B" --chose A --why "..." [--undo "..."]
  open-adhd verdict continue|narrow|pivot|stop --why "..."
  open-adhd demo "<what you showed>"
  open-adhd lesson "<mistake>" --rule "<guard>"
  open-adhd check [--json] · open-adhd gate [tick <id> --evidence "..."] [--json] · open-adhd stage next
  open-adhd heavy run [--wait sec] -- <cmd>
  open-adhd stats [--json]
  open-adhd hook [--format claude|agy] <Event>`);
        return cmd ? 1 : 0;
    }
  } catch (e) {
    console.error(e.message);
    return 1;
  }
}

const isMain = (() => {
  try { return !!process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
})();
if (isMain) process.exitCode = main();
