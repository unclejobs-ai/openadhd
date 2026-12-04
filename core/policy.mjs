// open-adhd core · tool-call policy: blocks, warnings, session counters (shared by every adapter). Split out of openadhd.mjs; the entry file re-exports everything here.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { t } from "./i18n.mjs";
import { normalizeCommandSig } from "./patterns.mjs";
import { STAGES, findRoot, load, isOff, ts, git, lines, logEvent, updateSession, warnedRecently } from "./state.mjs";
import { nowThing, daysSinceDemo } from "./work.mjs";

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
export function gitRoot(cwd) {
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

export function heavyLockDir() { return path.join(os.homedir(), ".openadhd", "heavy.lock.d"); }
export function procStart(pid) {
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
