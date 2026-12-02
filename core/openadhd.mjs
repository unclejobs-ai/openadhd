#!/usr/bin/env node
// openadhd core (Aim · Decide · Hold · Deliver): one dependency-free file shared by the CLI and every agent adapter.
// Fail-open by design: an internal error never stops the agent.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const VERSION = "0.4.0";
export const STAGES = ["frame", "prove", "ship", "learn", "grow"];
const STAGE_KO = { frame: "정하기", prove: "증명", ship: "출시", learn: "배우기", grow: "키우기", stopped: "멈춤" };
const DEFAULT_BUDGET = 1; // active build bets; more ideas wait in the queue
const QUEUE_MAX = 2;
const DEFAULT_BET_WEEKS = 2;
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
const appendJsonl = (file, obj) => fs.appendFileSync(file, JSON.stringify(obj) + "\n");
const readJsonl = (file) => { try { return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
const ts = () => new Date().toISOString();
const days = (ms) => ms / 86400000;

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
  fs.writeFileSync(kpath(root, "notnow.md"), "# NOT NOW\n\n지금은 아닌 것. 적어 두고 NOW로 돌아온다. 주간 정리(openadhd:triage) 때 다시 판정한다.\n\n");
  for (const f of ["decisions.jsonl", "lessons.jsonl", "demos.jsonl", "triage.jsonl", "now.jsonl"]) fs.writeFileSync(kpath(root, f), "");
  fs.writeFileSync(kpath(root, "refs.md"), "# 레퍼런스 · 라이브러리 · 오픈소스\n\n| 이름 | 링크 | 왜 | 라이선스 | 최근 활동 | 확인한 날 |\n|---|---|---|---|---|---|\n");
  fs.writeFileSync(kpath(root, ".gitignore"), "runtime/\noff\n");
  return { root, created: true };
}

// ---------- compass (facts, short) ----------
export function compass(root) {
  const s = load(root);
  const ns = s.northStar?.sentence || "";
  const active = s.bets.filter((b) => b.status === "active");
  const queued = s.bets.filter((b) => b.status === "queued").length;
  const parked = (fs.existsSync(kpath(root, "notnow.md")) ? fs.readFileSync(kpath(root, "notnow.md"), "utf8").match(/^- /gm) || [] : []).length;
  const bet = active.map((b) => {
    const left = b.due ? Math.ceil(days(new Date(b.due) - Date.now())) : null;
    const due = left === null ? "" : left < 0 ? ` · 기한 ${-left}일 지남` : ` · ${left}일 남음`;
    return `${b.id} ${b.title}${b.paths?.length ? ` (${b.paths.join(", ")})` : ""}${due}`;
  }).join(" / ") || "없음";
  return [
    `openadhd 상태 — ${s.name}: ${STAGES.indexOf(s.stage) >= 0 ? STAGES.indexOf(s.stage) + " " : ""}${STAGE_KO[s.stage] || s.stage} 단계. 북극성: ${ns || "아직 정하지 않음"}.`,
    `진행 중인 내기: ${bet}. 대기 ${queued} · NOT NOW ${parked}.${s.nonGoals?.length ? ` 하지 않기로 한 것: ${s.nonGoals.slice(0, 3).join(" · ")}.` : ""}`,
    `NOW: ${nowThing(root) || "없음 — openadhd now로 정하기"}.`,
  ].join("\n");
}
function compassHash(root) {
  try { const st = fs.statSync(kpath(root, "state.json")); return `${st.mtimeMs}:${st.size}`; } catch { return ""; }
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
    throw new Error(`범위 예산 초과: 진행 ${active}/${s.budget}, 대기 ${queued}/${QUEUE_MAX}. 하나를 끝내거나(openadhd bet done) 접거나(openadhd bet drop) NOT NOW로 미루세요(openadhd notnow).`);
  }
  save(root, s);
  return id;
}
export function betDone(root, id, status = "done") {
  const s = load(root);
  const b = s.bets.find((x) => x.id === id);
  if (!b) throw new Error(`내기 ${id}를 찾지 못했습니다.`);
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
  if (!VERDICTS.includes(v)) throw new Error("판정: continue(계속) | narrow(좁히기) | pivot(방향 바꾸기) | stop(멈추기)");
  if (!why) throw new Error("--why가 필요합니다. 무엇을 보고 그렇게 판단했나요?");
  const s = load(root);
  decide(root, { question: `${s.stage} 단계 판정`, options: VERDICTS, chose: v, why, kind: "verdict" });
  if (v === "stop") { s.stoppedFrom = s.stage; s.stage = "stopped"; }
  if (v === "pivot") { s.pivots = (s.pivots || 0) + 1; s.stage = "frame"; }
  save(root, s);
  return s.stage;
}
export function lesson(root, mistake, rule) {
  if (!mistake || !rule) throw new Error('openadhd lesson "<에이전트가 한 실수>" --rule "<다시 안 하게 하는 규칙>"');
  appendJsonl(kpath(root, "lessons.jsonl"), { at: ts(), mistake, rule });
  // Harness engineering (Mitchell Hashimoto): every mistake becomes a line the agent reads at start.
  const file = path.join(root, "AGENTS.md");
  const start = "<!-- openadhd:lessons:start -->", end = "<!-- openadhd:lessons:end -->";
  const all = readJsonl(kpath(root, "lessons.jsonl"));
  const block = `${start}\n## openadhd lessons (openadhd lesson으로만 추가)\n${all.map((l) => `- ${l.rule} — ${l.at.slice(0, 10)}: ${l.mistake}`).join("\n")}\n${end}`;
  const cur = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const next = cur.includes(start) ? cur.replace(new RegExp(`${start}[\\s\\S]*?${end}`), block) : (cur ? cur.trimEnd() + "\n\n" : "") + block + "\n";
  fs.writeFileSync(file, next);
  return all.length;
}
export function demo(root, what) {
  appendJsonl(kpath(root, "demos.jsonl"), { at: ts(), what });
}
// ---------- NOW / NOT NOW / NEVER (forked from gyeokmul: one thing held, a 30-second verdict on every pull) ----------
const VERDICT_KO = { now: "NOW (지금 바꿔 들임)", notnow: "NOT NOW (미룸)", never: "NEVER (버림)" };
export function setNow(root, thing) {
  const d = ts().slice(0, 10);
  const all = readJsonl(kpath(root, "now.jsonl")).filter((x) => x.date !== d);
  const prev = readJsonl(kpath(root, "now.jsonl")).find((x) => x.date === d) || {};
  all.push({ ...prev, date: d, thing, at: ts() });
  fs.writeFileSync(kpath(root, "now.jsonl"), all.map((x) => JSON.stringify(x)).join("\n") + "\n");
}
export function closeNow(root, did, output = "") {
  const d = ts().slice(0, 10);
  const rows = readJsonl(kpath(root, "now.jsonl"));
  const row = rows.find((x) => x.date === d);
  if (!row) throw new Error('NOW가 없습니다. 먼저 openadhd now "<지금 할 하나>"');
  row.did = did; row.output = output; row.closedAt = ts();
  fs.writeFileSync(kpath(root, "now.jsonl"), rows.map((x) => JSON.stringify(x)).join("\n") + "\n");
}
export function nowThing(root) {
  const d = ts().slice(0, 10);
  const row = readJsonl(kpath(root, "now.jsonl")).find((x) => x.date === d);
  return row && row.did === undefined ? row.thing : ""; // a closed NOW no longer holds
}
export function triage(root, what, verdict, why = "") {
  if (!VERDICT_KO[verdict]) throw new Error("판정은 하나: now | notnow | never");
  if (!what) throw new Error('openadhd triage "<끌린 것>" --verdict now|notnow|never --why "<5단계에서 정해진 이유>"');
  appendJsonl(kpath(root, "triage.jsonl"), { at: ts(), what, verdict, why, now: nowThing(root) });
  if (verdict === "notnow") notNow(root, what + (why ? ` — ${why}` : ""));
  if (verdict === "now") setNow(root, what);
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
const lines = (t) => t.split("\n").filter(Boolean);
const EXCLUDE = ["*/node_modules/*", "node_modules/*", "dist/*", "*/dist/*", "*.lock", "*package-lock.json", ".openadhd/*"].map((g) => ":(exclude)" + g);
// Shipped code only: notes, docs, tests and fixtures may mention paths, IPs and blank IDs on purpose.
const CODE_ONLY = [...EXCLUDE, ...["*.md", "*.txt", "*.css", "*.svg", "*.json", ".claude/*", ".codex/*", "docs/*", "design/*", "drivers/*", "*__tests__*", "test/*", "*/test/*", "tests/*", "*/tests/*", "Tests/*", "*/Tests/*", "e2e/*", "*/e2e/*", "*fixtures*", "*.test.*", "*.spec.*", "*_test.*", "*Tests.swift"].map((g) => ":(exclude)" + g)];
const SECRET_RE = "(AKIA[0-9A-Z]{16}|sk-ant-[A-Za-z0-9_-]{20,}|sk-(proj-)?[A-Za-z0-9]{32,}|ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35}|-----BEGIN ([A-Z]+ )?PRIVATE KEY-----|polar_(oat|pat|at)_[A-Za-z0-9]{20,}|sk_live_[A-Za-z0-9]{20,})";
const isCode = (f) => /\.(ts|tsx|js|jsx|mjs|cjs|swift|rs|go|py|kt|java|rb|c|cc|cpp|vue|svelte)$/.test(f) && !/(^|\/)(node_modules|dist|build|vendor)\//.test(f);
const isTest = (f) => /(^|\/)(tests?|__tests__|spec|Tests|e2e)\/|[._-](test|spec)\.|Tests?\.swift$|_test\.(go|py|rs)$/.test(f);

export function check(root) {
  const r = { root, items: [] };
  const add = (id, status, label, detail = "") => r.items.push({ id, status, label, detail });
  const isGit = git(root, ["rev-parse", "--is-inside-work-tree"]).trim() === "true";
  let s = null;
  try { s = load(root); } catch {}

  if (s) {
    add("northStar", s.northStar?.sentence ? "ok" : "fail", "북극성 한 문장", s.northStar?.sentence || "/openadhd:aim으로 정하세요");
    add("nonGoals", (s.nonGoals?.length || 0) >= 3 ? "ok" : "warn", "하지 않을 것 3개 이상", `${s.nonGoals?.length || 0}개`);
    const active = s.bets.filter((b) => b.status === "active");
    add("budget", active.length <= s.budget ? "ok" : "fail", "진행 중인 내기", `${active.length}/${s.budget}`);
    const overdue = active.filter((b) => b.due && new Date(b.due) < new Date());
    add("overdue", overdue.length ? "warn" : "ok", "기한 지난 내기", overdue.length ? overdue.map((b) => `${b.id} ${b.title}`).join(", ") + " → 끝내기·좁히기·접기 중 하나" : "없음");
  } else {
    add("state", "warn", "openadhd 상태 없음", "openadhd init");
  }
  if (!isGit) { add("git", "warn", "git 저장소 아님", ""); return finish(r); }

  const status = lines(git(root, ["status", "--porcelain"]));
  let oldest = 0;
  for (const l of status.slice(0, 400)) {
    const f = l.slice(3).split(" -> ").pop().replace(/^"|"$/g, "");
    try { const age = days(Date.now() - fs.statSync(path.join(root, f)).mtimeMs); if (age > oldest) oldest = age; } catch {}
  }
  const dirtyBad = status.length > 50 || (status.length > 0 && oldest > 7);
  add("dirty", dirtyBad ? (status.length > 50 ? "fail" : "warn") : "ok", "커밋 안 한 변경", `${status.length}개${status.length ? `, 가장 오래된 것 ${Math.floor(oldest)}일` : ""}`);

  const br = lines(git(root, ["for-each-ref", "--format=%(committerdate:unix) %(refname:short)", "refs/heads"]));
  const fresh = br.filter((l) => days(Date.now() - Number(l.split(" ")[0]) * 1000) <= 14).length;
  add("branches", fresh <= 3 ? "ok" : "warn", "최근 2주 활동 브랜치 (권장 3개 이하)", `${fresh}개 / 전체 ${br.length}개`);
  const behind = git(root, ["rev-list", "--count", "HEAD..@{u}"]).trim();
  if (behind) add("behind", Number(behind) === 0 ? "ok" : "warn", "원격보다 뒤처짐 (마지막 fetch 기준)", `${behind}커밋`);

  const files = lines(git(root, ["ls-files"]));
  const wf = files.filter((f) => /^\.github\/workflows\/.+\.ya?ml$/.test(f) || f === ".gitlab-ci.yml" || f.startsWith(".circleci/"));
  add("ci", wf.length ? "ok" : "fail", "자동 검사(CI) 설정", wf.length ? wf.slice(0, 3).join(", ") : "없음");

  // Code changed without tests in recent commits (better signal than a file ratio).
  const log = git(root, ["log", "-n", "20", "--name-only", "--format=@@%h"]).split("@@").slice(1);
  let codeOnly = 0, codeCommits = 0;
  for (const c of log) {
    const fs_ = lines(c).slice(1);
    const code = fs_.filter((f) => isCode(f) && !isTest(f)).length;
    if (!code) continue;
    codeCommits++;
    if (!fs_.some(isTest)) codeOnly++;
  }
  if (codeCommits) add("testsWithChanges", codeOnly / codeCommits <= 0.7 ? "ok" : "warn", "최근 코드 커밋 중 테스트 없이 바뀐 비율", `${codeOnly}/${codeCommits}`);

  const versions = collectVersions(root, files);
  const uniq = [...new Set(versions.map((v) => v.version))];
  if (versions.length) add("versions", uniq.length <= 1 ? "ok" : "warn", "앱 버전 표기 한 가지", versions.map((v) => `${v.file}=${v.version}`).slice(0, 6).join(", "));

  const personal = lines(git(root, ["grep", "-I", "-l", "-E", "(/Users/|/home/)[A-Za-z0-9._-]+/|[A-Za-z]:\\\\Users\\\\[A-Za-z0-9._-]+", "--", ".", ...CODE_ONLY]));
  add("personalPaths", personal.length ? "warn" : "ok", "출시 코드에 개인 경로", personal.length ? `${personal.length}개 파일: ${personal.slice(0, 4).join(", ")}` : "없음");
  const ips = lines(git(root, ["grep", "-I", "-l", "-E", "(^|[^0-9.])(100\\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])|192\\.168|10\\.[0-9]{1,3}|172\\.(1[6-9]|2[0-9]|3[01]))\\.[0-9]{1,3}\\.[0-9]{1,3}([^0-9]|$)", "--", ".", ...CODE_ONLY]));
  add("privateIPs", ips.length ? "warn" : "ok", "출시 코드에 사설 IP", ips.length ? `${ips.length}개 파일: ${ips.slice(0, 4).join(", ")}` : "없음");
  const empty = lines(git(root, ["grep", "-I", "-n", "-i", "-E", "(product_?id|organi[sz]ation_?id|org_?id|price_?id|checkout_?url|merchant_?id|store_?id)[\"']?[[:space:]]*[:=][[:space:]]*[\"'][\"']", "--", ".", ...CODE_ONLY]));
  add("emptyPayment", empty.length ? "fail" : "ok", "결제 설정 빈 값", empty.length ? empty.slice(0, 3).map((l) => l.split(":").slice(0, 2).join(":")).join(", ") : "없음");
  const secrets = lines(git(root, ["grep", "-I", "-l", "-E", SECRET_RE, "--", ".", ...EXCLUDE, ...["*gitleaks*", "*fixtures*", "*.snap", "*/testdata/*"].map((g) => ":(exclude)" + g)]));
  add("secrets", secrets.length ? "fail" : "ok", "저장소에 비밀 키 모양 문자열", secrets.length ? `${secrets.length}개 파일: ${secrets.slice(0, 4).join(", ")} (값은 표시하지 않음 · gitleaks로 재확인)` : "없음");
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
    { id: "northStar", label: "북극성 한 문장", auto: "northStar" },
    { id: "nonGoals", label: "하지 않을 것 3개 이상", auto: "nonGoals" },
    { id: "commitment", label: "대상 사용자가 시간·돈·평판 중 하나를 걸었다 (대기 명단, 선결제, 다음 약속 등)" },
    { id: "alternatives", label: "지금 그 사람들이 쓰는 대안을 직접 써 보고 차이를 적음" },
    { id: "channel", label: "첫 사용자를 어디서 데려올지(판매 경로) 한 줄 가설" },
  ],
  prove: [
    { id: "pretotype", label: "만들기 전에 가짜 시제품으로 수요를 쟀다 (가짜 문, 랜딩, 손으로 대신하기)" },
    { id: "tracer", label: "핵심 흐름 하나가 끝까지 돈다 (데모)" },
    { id: "oneUser", label: "내가 아닌 한 사람이 써 봤다" },
    { id: "externalWaits", label: "기다려야 하는 외부 일을 신청함 (서명 인증서, 결제 계정, 스토어 심사)" },
    { id: "budget", label: "범위 예산 안", auto: "budget" },
  ],
  ship: [
    { id: "ci", label: "PR 자동 검사", auto: "ci" },
    { id: "emptyPayment", label: "결제 설정 빈 값 없음", auto: "emptyPayment" },
    { id: "secrets", label: "비밀 키 없음", auto: "secrets" },
    { id: "personalPaths", label: "출시 코드에 개인 경로 없음", auto: "personalPaths" },
    { id: "privateIPs", label: "출시 코드에 사설 IP 없음", auto: "privateIPs" },
    { id: "cleanInstall", label: "깨끗한 기기에서 설치 → 결제 → 업데이트" },
    { id: "signedOrHttps", label: "서명·공증 또는 공개 HTTPS" },
  ],
  learn: [
    { id: "channelRun", label: "판매 경로 하나를 실제로 돌려 사람을 데려왔다" },
    { id: "metric", label: "핵심 지표 하나를 정하고 매주 잰다" },
    { id: "retained", label: "다시 돌아온 사용자 또는 돈을 낸 사용자가 있다" },
  ],
  grow: [],
};
const STRICT_AUTO = new Set(["personalPaths", "privateIPs", "secrets"]);
export function gate(root, stage) {
  const s = load(root);
  const st = stage || s.stage;
  const c = check(root);
  const byId = Object.fromEntries(c.items.map((i) => [i.id, i]));
  const ticks = s.gates?.[st] || {};
  const items = (GATES[st] || []).map((g) => {
    if (g.auto) {
      const it = byId[g.auto];
      const passed = !!it && it.status !== "fail" && !(STRICT_AUTO.has(g.auto) && it.status === "warn");
      return { ...g, passed, detail: it?.detail || "확인 불가" };
    }
    const t = ticks[g.id];
    return { ...g, passed: !!t, detail: t ? `${t.evidence} (${t.at.slice(0, 10)})` : `근거 필요: openadhd gate tick ${g.id} --evidence "..."` };
  });
  return { stage: st, items, passed: items.every((i) => i.passed) };
}
export function gateTick(root, id, evidence, stage) {
  if (!evidence || evidence.trim().length < 4) throw new Error('근거 없이 체크할 수 없습니다. --evidence "파일·링크·누가·언제"');
  const s = load(root);
  const st = stage || s.stage;
  if (!(GATES[st] || []).some((g) => g.id === id && !g.auto)) throw new Error(`${st} 단계에 사람이 체크하는 항목 ${id}가 없습니다.`);
  s.gates = s.gates || {};
  s.gates[st] = s.gates[st] || {};
  s.gates[st][id] = { evidence, at: ts() };
  save(root, s);
}
export function stageNext(root, { force = false, why = "" } = {}) {
  const s = load(root);
  const i = STAGES.indexOf(s.stage);
  if (i < 0) throw new Error(`지금은 ${STAGE_KO[s.stage] || s.stage} 상태입니다. 다시 시작하려면 openadhd set stage frame.`);
  if (i >= STAGES.length - 1) throw new Error("이미 마지막 단계입니다.");
  const g = gate(root);
  if (!g.passed && !force) {
    const miss = g.items.filter((x) => !x.passed).map((x) => `- ${x.label}: ${x.detail}`).join("\n");
    throw new Error(`관문을 아직 못 넘었습니다.\n${miss}\n억지로 넘기려면 --force --why "이유" (결정 영수증이 남습니다). 접거나 좁히려면 openadhd verdict.`);
  }
  if (!g.passed) {
    if (!why) throw new Error("--force에는 --why가 필요합니다.");
    decide(root, { question: `${s.stage} 관문을 못 넘은 채 다음 단계로 가는가`, options: ["기다린다", "넘긴다"], chose: "넘긴다", why, undo: "openadhd set stage " + s.stage, missing: g.items.filter((x) => !x.passed).map((x) => x.id) });
  }
  s.stage = STAGES[i + 1];
  save(root, s);
  return s.stage;
}

// ---------- tool-call policy (shared by all adapters) ----------
const SHELL_TOOLS = /^(bash|shell|powershell|monitor|exec|exec_command|run_terminal_cmd|terminal)$/i;
const WRITE_TOOLS = /^(write|edit|multiedit|create|notebookedit|str_replace|str_replace_editor|write_file|edit_file)$/i;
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
// Segment-level destructive patterns. `target` extracts what would be destroyed.
const DESTRUCTIVE = [
  { what: "rm -rf", re: /^\s*(sudo\s+)?rm\s+(-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*|-[a-zA-Z]*f[a-zA-Z]*r[a-zA-Z]*|-r\s+-f|-f\s+-r|--recursive\s+--force|--force\s+--recursive)\s+(.+)$/, target: (m) => m[3] },
  { what: "find -delete", re: /^\s*find\s+(\S+).*\s-delete\b/, target: (m) => m[1] },
  { what: "xargs rm", re: /\bxargs\b.*\brm\b/, target: () => "" },
  { what: "강제 push", re: /^\s*git\s+push\b(?!.*--force-with-lease)(?=.*(\s--force\b|\s-f\b|\s\+[\w./-]+|\s--mirror\b)).*$/, target: (m) => pushRefs(m[0]) },
  { what: "원격 브랜치 삭제", re: /^\s*git\s+push\b.*(\s--delete\b|\s-d\b|\s:[\w./-]+).*$/, target: (m) => pushRefs(m[0]) },
  { what: "git reset --hard", re: /^\s*git\s+reset\s+--hard\b(.*)$/, target: (m) => m[1] },
  { what: "git clean -f", re: /^\s*git\s+clean\s+-[a-zA-Z]*f/, target: () => "" },
  { what: "git branch -D", re: /^\s*git\s+branch\s+(-D|--delete\s+--force)\s+(.+)$/, target: (m) => m[2] },
  { what: "DB 지우기", re: /\b(drop\s+(table|database|schema)|truncate\s+table)\b/i, target: () => "" },
  { what: "디스크 덮어쓰기", re: /^\s*(sudo\s+)?dd\b(?=.*\bof=\/dev\/)/, target: () => "/dev" },
  { what: "인프라 파괴", re: /\b(terraform|tofu|pulumi)\s+destroy\b|\bkubectl\s+delete\s+(ns|namespace)\b/, target: () => "" },
];
function pushRefs(seg) { return seg.replace(/^\s*git\s+push\s*/, "").split(/\s+/).filter((x) => x && !x.startsWith("-")).join(" "); }
const PULL_PROMPT = /(끌린다|끌려|잠깐|이거 (해볼까|써볼까|넣을까|도입)|새로 (만들|시작)|설치해 ?(볼까|줘)|도입(해|할까)|let'?s try|should (i|we) (try|add|use)|new (tool|app|skill|plugin|idea))/i;
const INSTALL_CMD = /\b(brew\s+(install|tap)|npm\s+(i|install)\s+-g|pnpm\s+add\s+-g|bun\s+add\s+-g|pipx?\s+install|cargo\s+install|gh\s+skill\s+install|claude\s+plugin\s+install|mas\s+install)\b/;
export function looksLikePull(prompt = "") {
  const p = String(prompt);
  return PULL_PROMPT.test(p) || (/https?:\/\//.test(p) && /(써|도입|설치|넣|만들|해볼|try|add|use)/i.test(p));
}
const KILL_SWITCH_TOUCH = /(\.openadhd\/off\b|OPENADHD_OFF\s*=\s*1)/;
const CONFIRM = /#\s*openadhd:confirmed\s+(.+)$/;

/** Split a shell command into simple segments; the confirm marker is taken off first. */
export function segments(cmd) {
  const m = cmd.match(CONFIRM);
  const body = m ? cmd.slice(0, m.index) : cmd;
  return { confirmed: m ? m[1].trim() : "", parts: body.split(/\s*(?:&&|\|\||;|\||\n)\s*/).filter((x) => x.trim()) };
}
function expandHome(p) { return p.replace(/^~(?=\/|$)/, os.homedir()).replace(/^\$HOME(?=\/|$)/, os.homedir()).replace(/^\$\{HOME\}(?=\/|$)/, os.homedir()); }
/** Paths that can never be confirmed away: the filesystem root, home itself, or anything outside the project. */
function forbiddenTarget(targetStr, cwd, root, allowDot = false) {
  const base = root || gitRoot(cwd) || cwd;
  for (const raw of targetStr.split(/\s+/).filter((t) => t && !t.startsWith("-"))) {
    const t = raw.replace(/^["']|["']$/g, "");
    if (allowDot && (t === "." || t === "./")) continue;
    if (/^(\/|~|\$HOME|\$\{HOME\}|\*|\.\.?\/?\*?)$/.test(t)) return t;
    if (/[$`]/.test(t) && !/^\$(HOME|\{HOME\})\//.test(t)) return t; // unknown expansion
    const abs = path.resolve(cwd, expandHome(t));
    if (abs === os.homedir() || abs === "/" || path.relative(base, abs).startsWith("..")) return t;
  }
  return "";
}
function gitRoot(cwd) {
  try { return execFileSync("git", ["-C", cwd, "rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || null; } catch { return null; }
}
function commandOf(input) {
  if (!input || typeof input !== "object") return "";
  const c = input.command ?? input.cmd ?? input.script;
  return Array.isArray(c) ? c.join(" ") : typeof c === "string" ? c : "";
}
/** Files touched by a patch (Codex apply_patch, OpenCode patch, unified diff, omp hashline headers). */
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
  if (tool === "edit" && typeof input.input === "string" && /^\[[^\]\n]+#[0-9A-Fa-f]{4}\]/m.test(input.input)) return patchPaths(input.input); // omp hashline edit
  if (WRITE_TOOLS.test(tool)) {
    const p = input.file_path ?? input.filePath ?? input.path ?? input.target_file ?? input.notebook_path;
    return p ? [{ path: String(p), kind: "write" }] : [];
  }
  return [];
}
function globToRe(g) {
  const esc = g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\u0000/g, ".*");
  return new RegExp("^" + esc + (g.endsWith("/") ? ".*" : "(/.*)?") + "$");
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
function warnedRecently(root, key) {
  try {
    const f = kpath(root, path.join("runtime", "warned.json"));
    const m = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
    if (m[key] && Date.now() - m[key] < 6 * 3600000) return true;
    m[key] = Date.now();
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
    fs.rmSync(heavyLockDir(), { recursive: true, force: true }); // stale (dead or reused PID)
  } catch {}
  return null;
}
/** Heavy processes already running on this machine, wrapped or not. */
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

/** Returns { block?: string, warn?: string } for one tool call. Never throws. */
export function evaluateToolCall({ tool = "", input = {}, cwd = process.cwd() } = {}) {
  try {
    const root = findRoot(cwd);
    if (isOff(root)) return {};
    const t = String(tool);
    const isPatch = PATCH_TOOLS.test(t);
    const cmd = !isPatch && (SHELL_TOOLS.test(t) || !WRITE_TOOLS.test(t)) ? commandOf(input) : "";
    if (cmd) {
      if (KILL_SWITCH_TOUCH.test(cmd)) {
        logEvent(root, { rule: "killswitch", tool: t });
        return { block: "openadhd(끄기 스위치) — openadhd를 끄는 일은 사람이 직접 터미널에서 합니다. 에이전트는 끌 수 없습니다. 필요하면 사용자에게 이유와 함께 요청하세요." };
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
            return { block: `openadhd(지울 수 없는 대상: ${bad}) — 파일 시스템 루트·홈 폴더·프로젝트 밖·알 수 없는 변수는 확인 표시로도 지울 수 없습니다. 꼭 필요하면 사용자가 직접 터미널에서 하게 하세요.` };
          }
        }
        const ok = confirmed && (target ? target.split(/\s+/).filter((x) => x && !x.startsWith("-")).every((x) => confirmed.includes(x.replace(/^["']|["']$/g, ""))) : confirmed.length >= 3);
        if (!ok) {
          logEvent(root, { rule: "irreversible", what: hit.d.what });
          return { block: `openadhd(되돌릴 수 없는 명령: ${hit.d.what}) — 먼저 대상을 보여 주세요(ls, git log, git status, SELECT count 등). 그다음 같은 명령 끝에 \`# openadhd:confirmed ${target || "<대상>"}\`처럼 지울 대상을 그대로 적어 다시 실행하세요. 확인 표시는 그 대상에만 적용됩니다.` };
        }
      }
      // Only segments that actually start a heavy program count; grep/ps/echo that merely mention one don't.
      const READ_ONLY_HEAD = /^\s*(sudo\s+)?(grep|rg|pgrep|pkill|ps|ls|cat|echo|printf|head|tail|sed|awk|which|man|wc|less|kill)\b/;
      const heavySeg = segments(cmd).parts.some((seg) => !READ_ONLY_HEAD.test(seg) && HEAVY.some((re) => re.test(seg)));
      if (heavySeg && !/\b(open)?adhd(\.mjs)?\s+heavy\s+run\b/.test(cmd)) {
        const live = runningHeavy();
        if (live) {
          logEvent(root, { rule: "heavy-block" });
          return { block: `openadhd(무거운 작업은 기기당 하나) — 이미 돌고 있습니다: pid ${live.pid} \`${String(live.cmd).slice(0, 80)}\`. 끝날 때까지 기다리거나(\`openadhd heavy run -- <명령>\`은 줄 서서 기다립니다) 다른 기기에서 실행하세요.` };
        }
        if (root && !warnedRecently(root, "heavy")) return { warn: "openadhd: 무거운 명령입니다. 다음부터는 `openadhd heavy run -- <명령>`으로 감싸면 다른 무거운 일과 겹치지 않게 줄을 섭니다." };
      }
      if (INSTALL_CMD.test(cmd) && root && !warnedRecently(root, "install:" + cmd.slice(0, 60))) {
        logEvent(root, { rule: "install-pull" });
        return { warn: `openadhd(triage) — 새 도구를 들이는 중입니다. NOW(${nowThing(root) || "없음"})과 관계있나요? 5단계(누가 원했나 · 있는 걸로 되나 · 가장 작은 판 · 오늘 끝나나 · 손으로 3번 했나)로 판정하고 \`openadhd triage "<도구>" --verdict now|notnow|never\`로 남기세요.` };
      }
      return {};
    }
    const targets = writeTargets(t, input);
    if (!targets.length) return {};
    for (const w of targets) {
      const abs = path.resolve(cwd, expandHome(w.path));
      if (/(^|\/)\.openadhd\/off$/.test(abs) || abs === path.join(os.homedir(), ".openadhd", "off")) {
        logEvent(root, { rule: "killswitch", tool: t });
        return { block: "openadhd(끄기 스위치) — openadhd를 끄는 일은 사람이 직접 합니다." };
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
        return { block: `openadhd(출시 단계 기능 동결) — ${rel}은 진행 중인 내기 밖의 새 파일입니다. 출시에 꼭 필요하면 \`openadhd bet add\`로 내기에 넣고, 아니면 \`openadhd notnow\`로 미뤄 두세요.` };
      }
      if (inside === false) outside.push(rel);
      if (inside === null && STAGES.indexOf(s.stage) <= 1 && !active.length && !warnedRecently(root, "nobet")) {
        return { warn: "openadhd: 진행 중인 내기가 없습니다. 지금 하는 일을 `openadhd bet add \"<제목>\" --paths \"<경로>\"`로 적어 두면 범위를 지키기 쉽습니다." };
      }
    }
    const fresh = outside.filter((rel) => !warnedRecently(root, "scope:" + rel));
    if (fresh.length) {
      logEvent(root, { rule: "scope-warn", paths: fresh });
      return { warn: `openadhd(범위) — ${fresh.slice(0, 3).join(", ")}은 진행 중인 내기(${active.map((b) => b.id).join(", ")}) 밖입니다. 딴길이면 \`openadhd notnow "<아이디어>"\`에 적고 NOW로 돌아가고, 꼭 필요하면 /openadhd:triage로 내기를 바꾸세요.` };
    }
    return {};
  } catch {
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
    if (dirty > 50) out.push(`커밋 안 한 변경 ${dirty}개 — 묶어서 커밋하거나 버리기.`);
    if (!s.northStar?.sentence) out.push("북극성 문장이 아직 없음 (/openadhd:aim).");
    const overdue = s.bets.filter((b) => b.status === "active" && b.due && new Date(b.due) < new Date());
    if (overdue.length) out.push(`기한 지난 내기 ${overdue.map((b) => b.id).join(", ")} — 끝내기·좁히기·접기.`);
    if (!nowThing(root)) out.push('NOW가 없음 — openadhd now "<지금 할 하나>".');
    if (["prove", "ship"].includes(s.stage) && daysSinceDemo(root) > 7) out.push("7일 넘게 데모가 없음 — 눈에 보이는 작은 결과 하나를 만들고 `openadhd demo`로 남기기.");
    return out.length ? "[openadhd] " + out.join(" ") : "";
  } catch {
    return "";
  }
}

// ---------- hook protocol (Claude Code & Codex share this JSON shape) ----------
function readStdin() {
  try { return JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { return {}; }
}
export function hookResponse(event, payload) {
  const cwd = payload.cwd || process.cwd();
  const root = findRoot(cwd);
  if (isOff(root)) return null;
  if (event === "SessionStart" || event === "UserPromptSubmit") {
    if (!root) return null;
    // Inject at session start, then only when the state changed (each injection stays in context).
    const f = kpath(root, path.join("runtime", "compass.seen"));
    const h = compassHash(root);
    let seen = "";
    try { seen = fs.readFileSync(f, "utf8"); } catch {}
    const pullNote = event === "UserPromptSubmit" && looksLikePull(payload.prompt)
      ? `이 요청은 새 것에 끌린 것으로 보인다. NOW: ${nowThing(root) || "아직 없음"}. /openadhd:triage(30초, 5단계 판정 → NOW / NOT NOW / NEVER)를 먼저 거친다.`
      : "";
    if (event === "UserPromptSubmit" && seen === h) return pullNote ? { hookSpecificOutput: { hookEventName: event, additionalContext: pullNote } } : null;
    try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, h); } catch {}
    return { hookSpecificOutput: { hookEventName: event, additionalContext: compass(root) + (pullNote ? "\n" + pullNote : "") } };
  }
  if (event === "PreToolUse") {
    const v = evaluateToolCall({ tool: payload.tool_name, input: payload.tool_input, cwd });
    if (v.block) return { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: v.block } };
    return null;
  }
  if (event === "PostToolUse") {
    const v = evaluateToolCall({ tool: payload.tool_name, input: payload.tool_input, cwd });
    if (v.warn) return { hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: v.warn } };
    return null;
  }
  if (event === "Stop") {
    if (payload.stop_hook_active) return null;
    const m = stopReminders(cwd);
    return m ? { systemMessage: m } : null;
  }
  return null;
}

// ---------- heavy run (queues instead of refusing) ----------
function sleep(ms) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }
function heavyRun(argv, waitSec = 3600) {
  const dir = heavyLockDir();
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const deadline = Date.now() + waitSec * 1000;
  let told = false;
  for (;;) {
    liveHeavy(); // clears stale locks
    try { fs.mkdirSync(dir); break; } catch {} // atomic acquire
    if (Date.now() > deadline) { console.error("[openadhd] 기다리다 시간 초과. 다른 무거운 작업이 아직 돌고 있습니다."); return 75; }
    if (!told) { const l = liveHeavy(); console.error(`[openadhd] 줄 서는 중: ${l ? `pid ${l.pid} ${l.cmd}` : "다른 작업"} 이 끝나면 시작합니다.`); told = true; }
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
  if (!root) { console.error("openadhd 상태가 없습니다. 저장소 맨 위에서 `openadhd init`을 먼저 실행하세요."); process.exit(2); }
  return root;
}
const str = (v) => (typeof v === "string" ? v : "");

export function main(argv = process.argv.slice(2)) {
  const args = [...argv];
  const cmd = args.shift();
  const cwd = process.cwd();
  try {
    switch (cmd) {
      case "init": {
        const r = init(cwd, { name: str(flag(args, "name")) });
        console.log(r.created ? `openadhd를 시작했습니다: ${r.root}/.openadhd/\n다음: /openadhd:aim으로 누구·고통·약속을 정하세요.` : `이미 있습니다: ${r.root}/.openadhd/`);
        return 0;
      }
      case "status":
      case "compass": {
        const root = need(findRoot(cwd));
        if (flag(args, "json")) console.log(JSON.stringify(load(root), null, 2)); else console.log(compass(root));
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
        else if (key === "stage") { if (![...STAGES, "stopped"].includes(val)) throw new Error("단계: " + STAGES.join(", ")); decide(root, { question: "단계를 직접 바꾸는가", chose: val, why: "openadhd set stage", from: s.stage }); s.stage = val; }
        else if (key === "freeze") s.freezeInShip = val !== "off";
        else throw new Error("set north|who|pain|promise|nongoal|channel|budget|stage|freeze <값>");
        save(root, s);
        console.log("저장했습니다.");
        return 0;
      }
      case "bet": {
        const root = need(findRoot(cwd));
        const sub = args.shift();
        if (sub === "add") {
          const paths = str(flag(args, "paths", "")).split(",").map((x) => x.trim()).filter(Boolean);
          const weeks = Number(flag(args, "weeks", DEFAULT_BET_WEEKS)) || DEFAULT_BET_WEEKS;
          const id = betAdd(root, args.join(" "), paths, weeks);
          const b = load(root).bets.find((x) => x.id === id);
          console.log(b.status === "active" ? `내기 ${id} 시작 · 기한 ${b.due.slice(0, 10)} (${weeks}주). 기한이 지나면 연장보다 좁히거나 접기.` : `내기 ${id}는 대기열에 들어갔습니다 (진행 중인 내기를 끝내면 자동 시작).`);
        } else if (sub === "done" || sub === "drop") {
          const next = betDone(root, args[0], sub === "done" ? "done" : "dropped");
          console.log(`${args[0]}: ${sub === "done" ? "끝" : "접음"}${next ? ` · 대기 중이던 ${next} 시작` : ""}`);
        } else {
          for (const b of load(root).bets) console.log(`${b.id}\t${b.status}\t${b.title}\t${(b.paths || []).join(",")}\t${b.due ? b.due.slice(0, 10) : ""}`);
        }
        return 0;
      }
      case "decide": {
        const root = need(findRoot(cwd));
        const options = str(flag(args, "options", "")).split("|").filter(Boolean);
        const chose = str(flag(args, "chose")); const why = str(flag(args, "why")); const undo = str(flag(args, "undo", ""));
        if (!chose || !why) throw new Error('openadhd decide "<질문>" --options "A|B" --chose A --why "<이유>" [--undo "<되돌리는 법>"]');
        decide(root, { question: args.join(" "), options, chose, why, undo });
        console.log("결정 영수증을 남겼습니다: .openadhd/decisions.jsonl");
        return 0;
      }
      case "verdict": {
        const root = need(findRoot(cwd));
        const why = str(flag(args, "why"));
        const st = verdict(root, args[0], why);
        console.log({ continue: "계속합니다.", narrow: "좁힙니다. 내기를 더 작게 다시 적으세요.", pivot: "방향을 바꿉니다. 0단계(정하기)로 돌아갔습니다.", stop: "멈췄습니다. 접는 것도 진전입니다 — 배운 것을 남기세요." }[args[0]] + ` (단계: ${st})`);
        return 0;
      }
      case "lesson": {
        const root = need(findRoot(cwd));
        const rule = str(flag(args, "rule"));
        const n = lesson(root, args.join(" "), rule);
        console.log(`교훈 ${n}개째. AGENTS.md의 openadhd lessons 블록에 반영했습니다.`);
        return 0;
      }
      case "now": {
        const root = need(findRoot(cwd));
        if (args[0] === "done" || args[0] === "not") {
          closeNow(root, args[0] === "done", str(flag(args, "output", "")));
          console.log(args[0] === "done" ? "끝. 낸 것까지 적었으면 한 바퀴." : "안 했다 — 사실대로 적었습니다. 다음 NOW 하나만.");
        } else if (args.length) { setNow(root, args.join(" ")); console.log(`NOW: ${args.join(" ")}. 끝나면 openadhd now done --output "<낸 것>"`); }
        else console.log(nowThing(root) || "NOW 없음");
        return 0;
      }
      case "notnow": { const root = need(findRoot(cwd)); notNow(root, args.join(" ")); console.log(`NOT NOW에 적었습니다. NOW로 돌아가세요: ${nowThing(root) || "(없음)"}`); return 0; }
      case "triage": {
        const root = need(findRoot(cwd));
        const v = str(flag(args, "verdict")); const why = str(flag(args, "why", ""));
        triage(root, args.join(" "), v, why);
        console.log(`판정: ${VERDICT_KO[v]}. ${v === "now" ? "NOW가 바뀌었습니다. 가장 작은 판으로만." : "NOW로 돌아가세요: " + (nowThing(root) || "(없음)")}`);
        return 0;
      }
      case "demo": { const root = need(findRoot(cwd)); demo(root, args.join(" ")); console.log("데모를 남겼습니다. 눈에 보이는 진전이 다음 일을 끌고 갑니다."); return 0; }
      case "check": {
        const root = findRoot(cwd) || gitRoot(cwd) || cwd;
        const r = check(root);
        if (flag(args, "json")) { console.log(JSON.stringify(r, null, 2)); return 0; }
        console.log(`openadhd check · ${root} · 점수 ${r.score}/100`);
        for (const i of r.items) console.log(`${ICON[i.status]} ${i.label}${i.detail ? " — " + i.detail : ""}`);
        return 0;
      }
      case "gate": {
        const root = need(findRoot(cwd));
        if (args[0] === "tick") { gateTick(root, args[1], str(flag(args, "evidence"))); console.log(`${args[1]}: 근거와 함께 체크했습니다.`); return 0; }
        const g = gate(root, str(flag(args, "stage")) || undefined);
        console.log(`관문 · ${g.stage} (${STAGE_KO[g.stage]}) · ${g.passed ? "통과" : "아직"}`);
        for (const i of g.items) console.log(`${i.passed ? "✅" : "⬜"} ${i.label}${i.auto ? " [auto]" : " [근거]"} — ${i.detail}`);
        return 0;
      }
      case "stage": {
        const root = need(findRoot(cwd));
        if (args[0] !== "next") throw new Error('openadhd stage next [--force --why "..."]');
        const force = !!flag(args, "force");
        console.log(`다음 단계: ${stageNext(root, { force, why: str(flag(args, "why", "")) })}`);
        return 0;
      }
      case "heavy": {
        if (args[0] !== "run") throw new Error("openadhd heavy run [--wait 초] -- <명령>");
        const wait = Number(flag(args, "wait", 3600)) || 3600;
        const rest = args.indexOf("--") >= 0 ? args.slice(args.indexOf("--") + 1) : [];
        if (!rest.length) throw new Error("openadhd heavy run -- <명령>");
        return heavyRun(rest, wait);
      }
      case "stats": {
        const root = need(findRoot(cwd));
        const ev = readJsonl(kpath(root, path.join("runtime", "events.jsonl")));
        const by = {};
        for (const e of ev) by[e.rule] = (by[e.rule] || 0) + 1;
        console.log(Object.keys(by).length ? Object.entries(by).map(([k, v]) => `${k}\t${v}`).join("\n") : "아직 기록 없음");
        return 0;
      }
      case "hook": {
        const event = args.shift();
        let out = null;
        try { out = hookResponse(event, readStdin()); } catch { out = null; }
        if (out) process.stdout.write(JSON.stringify(out));
        return 0;
      }
      case "version":
      case "--version":
        console.log(VERSION);
        return 0;
      default:
        console.log(`openadhd ${VERSION} — 제품이 옆으로 새지 않게, 그리고 끝까지 가게
  openadhd init                          시작 (.openadhd/)
  openadhd status                        나침반
  openadhd now "<지금 할 하나>" | now done|not [--output "<낸 것>"]
  openadhd notnow "<지금은 아닌 것>"      NOT NOW 목록
  openadhd triage "<끌린 것>" --verdict now|notnow|never --why "..."
  openadhd set north|who|pain|promise|nongoal|channel <값>
  openadhd bet add "<제목>" --paths "src/a/**" [--weeks 2]   내기 (진행 1 · 대기 2)
  openadhd bet done|drop B1
  openadhd decide "<질문>" --options "A|B" --chose A --why "..." [--undo "..."]
  openadhd verdict continue|narrow|pivot|stop --why "..."
  openadhd demo "<보여 준 것>"
  openadhd lesson "<실수>" --rule "<규칙>"
  openadhd check [--json] · openadhd gate [tick <id> --evidence "..."] · openadhd stage next
  openadhd heavy run [--wait 초] -- <명령>
  openadhd stats`);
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