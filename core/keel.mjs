#!/usr/bin/env node
// Keel core: one dependency-free file shared by the CLI and every agent adapter.
// Fail-open by design: any internal error lets the agent continue.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const VERSION = "0.1.0";
export const STAGES = ["frame", "prove", "ship", "learn", "grow"];
const STAGE_KO = { frame: "정하기", prove: "증명", ship: "출시", learn: "배우기", grow: "키우기" };
const DEFAULT_BUDGET = 3;

// ---------- state ----------
export function findRoot(start = process.cwd()) {
  let dir = path.resolve(start);
  for (;;) {
    if (fs.existsSync(path.join(dir, ".keel", "keel.json"))) return dir;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}
const statePath = (root) => path.join(root, ".keel", "keel.json");
export function load(root) {
  return JSON.parse(fs.readFileSync(statePath(root), "utf8"));
}
function save(root, s) {
  fs.writeFileSync(statePath(root), JSON.stringify(s, null, 2) + "\n");
}
export function isOff(root) {
  if (process.env.KEEL_OFF === "1") return true;
  if (fs.existsSync(path.join(os.homedir(), ".keel", "off"))) return true;
  return !!root && fs.existsSync(path.join(root, ".keel", "off"));
}
function appendJsonl(file, obj) {
  fs.appendFileSync(file, JSON.stringify(obj) + "\n");
}
const now = () => new Date().toISOString();

export function init(dir, { name, northStar = "", stage = "frame" } = {}) {
  const root = path.resolve(dir);
  const k = path.join(root, ".keel");
  if (fs.existsSync(statePath(root))) return { root, created: false };
  fs.mkdirSync(path.join(k, "runtime"), { recursive: true });
  const s = {
    version: 1,
    name: name || path.basename(root),
    northStar: { who: "", pain: "", promise: "", sentence: northStar },
    nonGoals: [],
    stage,
    budget: DEFAULT_BUDGET,
    freezeInShip: true,
    bets: [],
    gates: {},
    createdAt: now(),
  };
  save(root, s);
  fs.writeFileSync(path.join(k, "parking.md"), "# 주차장\n\n떠오른 아이디어를 여기 적고 원래 일로 돌아온다.\n\n");
  fs.writeFileSync(path.join(k, "decisions.jsonl"), "");
  fs.writeFileSync(path.join(k, ".gitignore"), "runtime/\noff\n");
  return { root, created: true };
}

// ---------- compass ----------
export function compass(root) {
  const s = load(root);
  const ns = s.northStar?.sentence || [s.northStar?.who, s.northStar?.pain, s.northStar?.promise].filter(Boolean).join(" / ");
  const active = s.bets.filter((b) => b.status === "active");
  const lines = [
    `[Keel] ${s.name} · 단계 ${STAGES.indexOf(s.stage)} ${STAGE_KO[s.stage] || s.stage} · 내기 ${active.length}/${s.budget}`,
    `북극성: ${ns || "(아직 없음 — keel-frame 스킬로 먼저 정하세요)"}`,
  ];
  if (active.length) lines.push(`진행 중: ${active.map((b) => `${b.id} ${b.title}${b.paths?.length ? ` [${b.paths.join(", ")}]` : ""}`).join(" · ")}`);
  if (s.nonGoals?.length) lines.push(`하지 않을 것: ${s.nonGoals.slice(0, 5).join(" · ")}`);
  lines.push(stageHint(s.stage));
  lines.push("새 아이디어는 `keel park`, 결정은 `keel decide`, 무거운 명령은 `keel heavy run --`.");
  return lines.join("\n");
}
function stageHint(stage) {
  return {
    frame: "지금 할 일: 대상 · 고통 · 약속을 정하고 근거를 모은다. 코드는 아직 아니다.",
    prove: "지금 할 일: 핵심 흐름 하나를 끝까지 잇고 한 사람에게 써 보게 한다. 화면을 늘리지 않는다.",
    ship: "지금 할 일: 서명 · 결제 · 업데이트 · 자동 검사 · 오류 추적. 기능 동결 중 — 내기 밖에 새 파일을 만들지 않는다.",
    learn: "지금 할 일: 지표 하나를 재고 사용자에게 듣는다. 지표와 무관한 기능은 주차장으로.",
    grow: "지금 할 일: 한 번에 하나씩 넓힌다. 넓힐 때마다 결정 영수증.",
  }[stage] || "";
}

// ---------- bets / parking / decisions ----------
export function betAdd(root, title, paths = []) {
  const s = load(root);
  const active = s.bets.filter((b) => b.status === "active");
  if (active.length >= s.budget) {
    throw new Error(`범위 예산 초과: 진행 중인 내기 ${active.length}/${s.budget}. 하나를 끝내거나(keel bet done) 주차장에 두세요(keel park).`);
  }
  const id = "B" + (s.bets.length + 1);
  s.bets.push({ id, title, paths, status: "active", startedAt: now() });
  save(root, s);
  return id;
}
export function betDone(root, id, status = "done") {
  const s = load(root);
  const b = s.bets.find((x) => x.id === id);
  if (!b) throw new Error(`내기 ${id}를 찾지 못했습니다.`);
  b.status = status;
  b.endedAt = now();
  save(root, s);
}
export function park(root, idea) {
  fs.appendFileSync(path.join(root, ".keel", "parking.md"), `- ${now().slice(0, 10)} ${idea}\n`);
}
export function decide(root, d) {
  const rec = { at: now(), ...d };
  appendJsonl(path.join(root, ".keel", "decisions.jsonl"), rec);
  return rec;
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
const EXCLUDE = [":(exclude)**/node_modules/**", ":(exclude)**/dist/**", ":(exclude)**/*.lock", ":(exclude)**/package-lock.json", ":(exclude).keel/**"];
// Shipped code only: notes, handoffs, docs, tests and fixtures may mention paths, IPs and blank IDs on purpose.
const CODE_ONLY = [...EXCLUDE, ...["*.md", "*.txt", "*.css", "*.svg", "*.json", ".claude/*", ".codex/*", "docs/*", "design/*", "drivers/*", "*__tests__*", "test/*", "*/test/*", "tests/*", "*/tests/*", "Tests/*", "*/Tests/*", "e2e/*", "*/e2e/*", "*fixtures*", "*.test.*", "*.spec.*", "*_test.*", "*Tests.swift"].map((g) => ":(exclude)" + g)];

export function check(root) {
  const r = { root, items: [] };
  const add = (id, status, label, detail = "") => r.items.push({ id, status, label, detail });
  const isGit = git(root, ["rev-parse", "--is-inside-work-tree"]).trim() === "true";
  let s = null;
  try { s = load(root); } catch {}

  if (s) {
    const ns = s.northStar?.sentence || "";
    add("northStar", ns ? "ok" : "fail", "북극성 한 문장", ns || "keel-frame으로 정하세요");
    add("nonGoals", (s.nonGoals?.length || 0) >= 3 ? "ok" : "warn", "하지 않을 것 3개 이상", `${s.nonGoals?.length || 0}개`);
    const active = s.bets.filter((b) => b.status === "active").length;
    add("budget", active <= s.budget ? "ok" : "fail", "범위 예산", `${active}/${s.budget}`);
  } else {
    add("keel", "warn", "Keel 상태 없음", "keel init");
  }
  if (!isGit) {
    add("git", "warn", "git 저장소 아님", "");
    return finish(r);
  }
  const dirty = lines(git(root, ["status", "--porcelain"])).length;
  add("dirty", dirty <= 50 ? (dirty <= 15 ? "ok" : "warn") : "fail", "커밋 안 한 변경", `${dirty}개`);
  const branches = lines(git(root, ["branch", "--list"])).length;
  add("branches", branches <= 10 ? "ok" : "warn", "로컬 브랜치 수", `${branches}개`);
  const behind = git(root, ["rev-list", "--count", "HEAD..@{u}"]).trim();
  if (behind) add("behind", Number(behind) === 0 ? "ok" : "warn", "원격보다 뒤처짐(마지막 fetch 기준)", `${behind}커밋`);

  const files = lines(git(root, ["ls-files"]));
  const wf = files.filter((f) => /^\.github\/workflows\/.+\.ya?ml$/.test(f) || f === ".gitlab-ci.yml" || f.startsWith(".circleci/"));
  add("ci", wf.length ? "ok" : "fail", "자동 검사(CI) 설정", wf.length ? wf.slice(0, 3).join(", ") : "없음");
  const code = files.filter((f) => /\.(ts|tsx|js|jsx|mjs|swift|rs|go|py|kt|java|rb|c|cc|cpp)$/.test(f) && !/(^|\/)(node_modules|dist|build|vendor)\//.test(f));
  const tests = code.filter((f) => /(^|\/)(tests?|__tests__|spec|Tests)\/|[._-](test|spec)\.|Tests?\.swift$|_test\.(go|py|rs)$/.test(f));
  const ratio = code.length ? tests.length / code.length : 0;
  add("tests", ratio >= 0.15 ? "ok" : ratio > 0 ? "warn" : "fail", "테스트 파일 비율", `${tests.length}/${code.length} (${Math.round(ratio * 100)}%)`);

  const versions = collectVersions(root, files);
  const uniq = [...new Set(versions.map((v) => v.version))];
  if (versions.length) add("versions", uniq.length <= 1 ? "ok" : "warn", "버전 표기 한 가지", versions.map((v) => `${v.file}=${v.version}`).slice(0, 6).join(", "));

  const personal = lines(git(root, ["grep", "-I", "-l", "-E", "/Users/[A-Za-z0-9._-]+/", "--", ".", ...CODE_ONLY]));
  add("personalPaths", personal.length ? "warn" : "ok", "코드에 개인 경로(/Users/이름/)", personal.length ? `${personal.length}개 파일: ${personal.slice(0, 4).join(", ")}` : "없음");
  const ips = lines(git(root, ["grep", "-I", "-l", "-E", "(^|[^0-9.])(100\\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])|192\\.168)\\.[0-9]{1,3}\\.[0-9]{1,3}([^0-9]|$)", "--", ".", ...CODE_ONLY]));
  add("privateIPs", ips.length ? "warn" : "ok", "코드에 사설 IP(Tailscale·공유기)", ips.length ? `${ips.length}개 파일: ${ips.slice(0, 4).join(", ")}` : "없음");
  const empty = lines(git(root, ["grep", "-I", "-n", "-i", "-E", "(product_?id|organi[sz]ation_?id|org_?id|price_?id|checkout_?url|merchant_?id|store_?id)[\"']?[[:space:]]*[:=][[:space:]]*[\"'][\"']", "--", ".", ...CODE_ONLY]));
  add("emptyPayment", empty.length ? "fail" : "ok", "결제 설정 빈 값", empty.length ? empty.slice(0, 3).join(" | ").slice(0, 300) : "없음");
  const todo = lines(git(root, ["grep", "-I", "-c", "-w", "-E", "(TODO|FIXME|HACK|XXX)", "--", ".", ...EXCLUDE])).reduce((n, l) => n + Number(l.split(":").pop() || 0), 0);
  add("todos", todo <= 50 ? "ok" : "warn", "TODO/FIXME/HACK", `${todo}개`);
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
    if (/(^|\/)(node_modules|vendor|examples?|fixtures?|test|tests)\//.test(f)) continue;
    if (base === "package.json" && f.split("/").length <= 3) {
      const m = read(f).match(/"version"\s*:\s*"([^"]+)"/); if (m) out.push({ file: f, version: m[1] });
    } else if (base === "Cargo.toml" && f.split("/").length <= 3) {
      const m = read(f).match(/^\s*version\s*=\s*"([^"]+)"/m); if (m) out.push({ file: f, version: m[1] });
    } else if (base === "Info.plist" && f.split("/").length <= 4) {
      const m = read(f).match(/CFBundleShortVersionString<\/key>\s*<string>([^<$]+)<\/string>/); if (m) out.push({ file: f, version: m[1] });
    } else if (base === "pyproject.toml" && f.split("/").length <= 2) {
      const m = read(f).match(/^\s*version\s*=\s*"([^"]+)"/m); if (m) out.push({ file: f, version: m[1] });
    }
  }
  return out.slice(0, 12);
}

// ---------- gates ----------
const GATES = {
  frame: [
    { id: "northStar", label: "북극성 한 문장", auto: "northStar" },
    { id: "nonGoals", label: "하지 않을 것 3개 이상", auto: "nonGoals" },
    { id: "evidence5", label: "대상 사용자 5명 또는 그만큼의 근거" },
    { id: "competitors3", label: "경쟁 제품 3개를 써 보고 차이를 적음" },
  ],
  prove: [
    { id: "tracer", label: "핵심 흐름 하나가 끝까지 돈다" },
    { id: "oneUser", label: "내가 아닌 한 사람이 써 봤다" },
    { id: "budget", label: "범위 예산 안", auto: "budget" },
  ],
  ship: [
    { id: "ci", label: "PR 자동 검사", auto: "ci" },
    { id: "emptyPayment", label: "결제 설정 빈 값 없음", auto: "emptyPayment" },
    { id: "personalPaths", label: "개인 경로 없음", auto: "personalPaths" },
    { id: "privateIPs", label: "사설 IP 없음", auto: "privateIPs" },
    { id: "versions", label: "버전 표기 한 가지", auto: "versions" },
    { id: "dirty", label: "커밋 안 한 변경 50개 이하", auto: "dirty" },
    { id: "cleanInstall", label: "깨끗한 기기에서 설치→결제→업데이트" },
    { id: "signedOrHttps", label: "서명·공증 또는 공개 HTTPS" },
    { id: "errorsPrivacy", label: "오류 추적과 개인정보 고지" },
  ],
  learn: [
    { id: "metric4w", label: "핵심 지표를 4주 동안 쟀다" },
    { id: "users10", label: "실사용자 10명 또는 유료 사용자" },
    { id: "reviews4", label: "주간 리뷰 4번" },
  ],
  grow: [],
};
export function gate(root, stage) {
  const s = load(root);
  const st = stage || s.stage;
  const c = check(root);
  const byId = Object.fromEntries(c.items.map((i) => [i.id, i]));
  const ticks = s.gates?.[st] || {};
  const items = (GATES[st] || []).map((g) => {
    if (g.auto) {
      const it = byId[g.auto];
      const passed = it ? it.status !== "fail" && !(g.auto === "personalPaths" || g.auto === "privateIPs" || g.auto === "versions" ? it.status === "warn" : false) : false;
      return { ...g, passed, detail: it?.detail || "확인 불가" };
    }
    const t = ticks[g.id];
    return { ...g, passed: !!t, detail: t ? `${t.evidence} (${t.at.slice(0, 10)})` : "근거 필요: keel gate tick " + g.id + ' --evidence "..."' };
  });
  return { stage: st, items, passed: items.every((i) => i.passed) };
}
export function gateTick(root, id, evidence, stage) {
  if (!evidence || evidence.trim().length < 4) throw new Error("근거 없이 체크할 수 없습니다. --evidence \"파일·링크·누가·언제\"");
  const s = load(root);
  const st = stage || s.stage;
  if (!(GATES[st] || []).some((g) => g.id === id && !g.auto)) throw new Error(`${st} 단계에 사람이 체크하는 항목 ${id}가 없습니다.`);
  s.gates = s.gates || {};
  s.gates[st] = s.gates[st] || {};
  s.gates[st][id] = { evidence, at: now() };
  save(root, s);
}
export function stageNext(root, { force = false, why = "" } = {}) {
  const s = load(root);
  const i = STAGES.indexOf(s.stage);
  if (i >= STAGES.length - 1) throw new Error("이미 마지막 단계입니다.");
  const g = gate(root);
  if (!g.passed && !force) {
    const miss = g.items.filter((x) => !x.passed).map((x) => `- ${x.label}: ${x.detail}`).join("\n");
    throw new Error(`관문을 아직 못 넘었습니다.\n${miss}\n억지로 넘기려면 --force --why "이유" (결정 영수증이 남습니다).`);
  }
  if (!g.passed) {
    if (!why) throw new Error("--force에는 --why가 필요합니다.");
    decide(root, { question: `${s.stage} 관문을 못 넘은 채 다음 단계로 가는가`, options: ["기다린다", "넘긴다"], chose: "넘긴다", why, undo: "keel stage set " + s.stage, missing: g.items.filter((x) => !x.passed).map((x) => x.id) });
  }
  s.stage = STAGES[i + 1];
  save(root, s);
  return s.stage;
}

// ---------- tool-call policy (shared by all adapters) ----------
const HEAVY = [
  /\bghidra\b|analyzeHeadless|--provider\s+ghidra/i,
  /\bxcodebuild\b(?!.*-list)/,
  /\bcargo\s+build\b.*--release/,
  /\bdocker\s+(build|compose\s+up\s+--build)\b/,
  /\b(next|vite|turbo)\s+build\b/,
  /\b(pnpm|npm|yarn|bun)\s+(run\s+)?(build|test:all|e2e)\b/,
  /\bplaywright\s+test\b(?!.*--grep)/,
  /\b(npm|pnpm)\s+(ci|install)\b/,
];
const IRREVERSIBLE = [
  { re: /\brm\s+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r)\b/, what: "rm -rf" },
  { re: /\bgit\s+push\b.*(\s--force(?!-with-lease)\b|\s-f\b)/, what: "강제 push" },
  { re: /\bgit\s+reset\s+--hard\b/, what: "git reset --hard" },
  { re: /\bgit\s+clean\s+-[a-zA-Z]*f/, what: "git clean -f" },
  { re: /\bgit\s+branch\s+-D\b/, what: "git branch -D" },
  { re: /\b(drop\s+(table|database|schema)|truncate\s+table)\b/i, what: "DB 지우기" },
  { re: /\bdd\s+if=.*\bof=\/dev\//, what: "디스크 덮어쓰기" },
];
const CONFIRM = /keel:confirmed\b/;
const heavyLock = () => path.join(os.homedir(), ".keel", "heavy.lock");
function liveHeavy() {
  try {
    const { pid, cmd, at } = JSON.parse(fs.readFileSync(heavyLock(), "utf8"));
    process.kill(pid, 0);
    return { pid, cmd, at };
  } catch {
    return null;
  }
}
function commandOf(input) {
  if (!input || typeof input !== "object") return "";
  const c = input.command ?? input.cmd ?? input.script ?? input.code;
  return Array.isArray(c) ? c.join(" ") : typeof c === "string" ? c : "";
}
function pathOf(input) {
  if (!input || typeof input !== "object") return "";
  return input.file_path ?? input.filePath ?? input.path ?? input.target_file ?? "";
}
const WRITE_TOOLS = /^(write|edit|multiedit|create|apply_patch|str_replace|notebookedit)$/i;
function globToRe(g) {
  const esc = g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\u0000/g, ".*");
  return new RegExp("^" + esc + (g.endsWith("/") ? ".*" : "(/.*)?") + "$");
}
function insideBets(rel, bets) {
  const pats = bets.flatMap((b) => b.paths || []);
  if (!pats.length) return null; // no paths declared: cannot judge
  return pats.some((p) => globToRe(p).test(rel));
}
const ALWAYS_OK = /^(\.keel\/|docs?\/|README|CHANGELOG|AGENTS\.md|CLAUDE\.md|\.github\/)/i;

/** Returns { block?: string, warn?: string } for one tool call. Never throws. */
export function evaluateToolCall({ tool = "", input = {}, cwd = process.cwd() } = {}) {
  try {
    const root = findRoot(cwd);
    if (isOff(root)) return {};
    const cmd = commandOf(input);
    if (cmd) {
      if (!CONFIRM.test(cmd)) {
        const hit = IRREVERSIBLE.find((x) => x.re.test(cmd));
        if (hit) {
          return {
            block: `Keel(되돌릴 수 없는 명령: ${hit.what}) — 먼저 대상을 눈으로 확인하세요: 어떤 기기·폴더·브랜치·DB인지 출력(ls, git log, SELECT count 등)해서 사용자에게 보여 준 뒤, 같은 명령 끝에 \`# keel:confirmed <대상>\`을 붙여 다시 실행하세요. (법전 A28)`,
          };
        }
      }
      if (HEAVY.some((re) => re.test(cmd)) && !/\bkeel\s+heavy\s+run\b/.test(cmd)) {
        const live = liveHeavy();
        if (live) return { block: `Keel(무거운 작업은 기기당 하나) — 이미 돌고 있습니다: pid ${live.pid} \`${String(live.cmd).slice(0, 80)}\` (${live.at}). 끝날 때까지 기다리거나 다른 기기에서 실행하세요.` };
        return { warn: "Keel: 무거운 명령으로 보입니다. 같은 기기에서 다른 무거운 일이 겹치지 않게 `keel heavy run -- <명령>`으로 감싸 실행하세요." };
      }
    }
    if (!root) return {};
    const p = pathOf(input);
    if (p && WRITE_TOOLS.test(tool)) {
      const s = load(root);
      const rel = path.relative(root, path.resolve(cwd, p));
      if (rel.startsWith("..") || ALWAYS_OK.test(rel)) return {};
      const active = s.bets.filter((b) => b.status === "active");
      const inside = insideBets(rel, active);
      const exists = fs.existsSync(path.resolve(cwd, p));
      if (s.stage === "ship" && s.freezeInShip && inside === false && !exists) {
        return { block: `Keel(출시 단계 기능 동결) — ${rel}은 진행 중인 내기 밖의 새 파일입니다. 출시에 꼭 필요하면 \`keel bet add\`로 내기에 넣고, 아니면 \`keel park\`로 주차장에 두세요.` };
      }
      if (inside === false) {
        return { warn: `Keel(범위) — ${rel}은 진행 중인 내기(${active.map((b) => b.id).join(", ")}) 밖입니다. 지금 단계의 일이 맞는지 확인하고, 딴길이면 \`keel park "<아이디어>"\`에 적고 돌아오세요.` };
      }
      if (inside === null && STAGES.indexOf(s.stage) <= 1 && !active.length) {
        return { warn: "Keel: 진행 중인 내기가 없습니다. 지금 하는 일을 `keel bet add \"<제목>\" --paths \"<경로>\"`로 먼저 적어 두세요." };
      }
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
    const dirty = lines(git(root, ["status", "--porcelain"])).length;
    if (dirty > 50) out.push(`커밋 안 한 변경이 ${dirty}개입니다. 묶어서 커밋하거나 버리세요(투두는 130개까지 쌓였었습니다).`);
    const s = load(root);
    if (!s.northStar?.sentence) out.push("북극성 문장이 아직 없습니다 (keel-frame).");
    const active = s.bets.filter((b) => b.status === "active");
    if (active.length > s.budget) out.push(`내기 ${active.length}/${s.budget} — 예산을 넘었습니다.`);
    return out.length ? "[Keel] " + out.join(" ") : "";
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
    return { hookSpecificOutput: { hookEventName: event, additionalContext: compass(root) } };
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

// ---------- heavy run ----------
function heavyRun(argv) {
  const live = liveHeavy();
  if (live) {
    console.error(`[Keel] 무거운 작업이 이미 돌고 있습니다: pid ${live.pid} ${live.cmd} (${live.at})`);
    process.exit(75);
  }
  fs.mkdirSync(path.dirname(heavyLock()), { recursive: true });
  fs.writeFileSync(heavyLock(), JSON.stringify({ pid: process.pid, cmd: argv.join(" "), at: now() }));
  try {
    execFileSync(argv[0], argv.slice(1), { stdio: "inherit" });
    return 0;
  } catch (e) {
    return typeof e.status === "number" ? e.status : 1;
  } finally {
    try { fs.unlinkSync(heavyLock()); } catch {}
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
  if (!root) { console.error("Keel 상태가 없습니다. 저장소 맨 위에서 `keel init`을 먼저 실행하세요."); process.exit(2); }
  return root;
}

export function main(argv = process.argv.slice(2)) {
  const args = [...argv];
  const cmd = args.shift();
  const cwd = process.cwd();
  try {
    switch (cmd) {
      case "init": {
        const name = flag(args, "name");
        const r = init(cwd, { name });
        console.log(r.created ? `Keel을 시작했습니다: ${r.root}/.keel/\n다음: keel-frame 스킬로 북극성을 정하거나 \`keel set north "<한 문장>"\`` : `이미 있습니다: ${r.root}/.keel/`);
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
        else if (key === "who" || key === "pain" || key === "promise") s.northStar[key] = val;
        else if (key === "nongoal") s.nonGoals.push(val);
        else if (key === "budget") s.budget = Math.max(1, Number(val) || DEFAULT_BUDGET);
        else if (key === "stage") { if (!STAGES.includes(val)) throw new Error("단계: " + STAGES.join(", ")); decide(root, { question: "단계를 직접 바꾸는가", chose: val, why: "keel set stage", from: s.stage }); s.stage = val; }
        else if (key === "freeze") s.freezeInShip = val !== "off";
        else throw new Error("set north|who|pain|promise|nongoal|budget|stage|freeze <값>");
        save(root, s);
        console.log("저장했습니다.");
        return 0;
      }
      case "bet": {
        const root = need(findRoot(cwd));
        const sub = args.shift();
        if (sub === "add") {
          const paths = String(flag(args, "paths", "") || "").split(",").map((x) => x.trim()).filter(Boolean);
          const id = betAdd(root, args.join(" "), paths);
          console.log(`내기 ${id}를 시작했습니다.`);
        } else if (sub === "done" || sub === "drop") {
          betDone(root, args[0], sub === "done" ? "done" : "dropped");
          console.log(`${args[0]}: ${sub}`);
        } else {
          for (const b of load(root).bets) console.log(`${b.id}\t${b.status}\t${b.title}\t${(b.paths || []).join(",")}`);
        }
        return 0;
      }
      case "park": {
        const root = need(findRoot(cwd));
        park(root, args.join(" "));
        console.log("주차장에 적었습니다. 원래 하던 일로 돌아가세요.");
        return 0;
      }
      case "decide": {
        const root = need(findRoot(cwd));
        const options = String(flag(args, "options", "") || "").split("|").filter(Boolean);
        const chose = flag(args, "chose"); const why = flag(args, "why"); const undo = flag(args, "undo", "");
        if (!chose || !why) throw new Error('keel decide "<질문>" --options "A|B" --chose A --why "<이유>" [--undo "<되돌리는 법>"]');
        decide(root, { question: args.join(" "), options, chose, why, undo });
        console.log("결정 영수증을 남겼습니다: .keel/decisions.jsonl");
        return 0;
      }
      case "check": {
        const root = findRoot(cwd) || cwd;
        const r = check(root);
        if (flag(args, "json")) { console.log(JSON.stringify(r, null, 2)); return 0; }
        console.log(`Keel check · ${root} · 점수 ${r.score}/100`);
        for (const i of r.items) console.log(`${ICON[i.status]} ${i.label}${i.detail ? " — " + i.detail : ""}`);
        return 0;
      }
      case "gate": {
        const root = need(findRoot(cwd));
        if (args[0] === "tick") {
          const id = args[1]; const evidence = flag(args, "evidence");
          gateTick(root, id, typeof evidence === "string" ? evidence : "");
          console.log(`${id}: 근거와 함께 체크했습니다.`);
          return 0;
        }
        const g = gate(root, flag(args, "stage"));
        console.log(`관문 · ${g.stage} (${STAGE_KO[g.stage]}) · ${g.passed ? "통과" : "아직"}`);
        for (const i of g.items) console.log(`${i.passed ? "✅" : "⬜"} ${i.label}${i.auto ? " [auto]" : " [근거]"} — ${i.detail}`);
        return 0;
      }
      case "stage": {
        const root = need(findRoot(cwd));
        if (args[0] !== "next") throw new Error("keel stage next [--force --why \"...\"]");
        const force = !!flag(args, "force"); const why = flag(args, "why", "");
        console.log(`다음 단계: ${stageNext(root, { force, why: typeof why === "string" ? why : "" })}`);
        return 0;
      }
      case "heavy": {
        if (args[0] !== "run") throw new Error("keel heavy run -- <명령>");
        const rest = args.slice(args.indexOf("--") + 1);
        if (!rest.length) throw new Error("keel heavy run -- <명령>");
        return heavyRun(rest);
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
        console.log(`keel ${VERSION} — 제품이 옆으로 새지 않게
  keel init                         시작 (.keel/ 생성)
  keel status                       나침반 보기
  keel set north "<한 문장>"         북극성 (who|pain|promise|nongoal|budget|stage|freeze)
  keel bet add "<제목>" --paths "src/a/**,src/b.ts"   내기 시작 (예산 기본 3)
  keel bet done|drop B1             내기 끝내기
  keel park "<아이디어>"             주차장에 적기
  keel decide "<질문>" --options "A|B" --chose A --why "..." [--undo "..."]
  keel check [--json]               저장소 점검
  keel gate | keel gate tick <id> --evidence "..."
  keel stage next [--force --why "..."]
  keel heavy run -- <명령>           기기당 무거운 작업 하나`);
        return cmd ? 1 : 0;
    }
  } catch (e) {
    console.error(e.message);
    return 1;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) process.exitCode = main();