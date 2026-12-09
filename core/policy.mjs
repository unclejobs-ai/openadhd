// open-adhd core · tool-call policy: decide block / warn for one call, count failures, stop reminders (shared by every adapter).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { t } from "./i18n.mjs";
import { normalizeCommandSig } from "./patterns.mjs";
import { STAGES, findRoot, load, isOff, ts, git, lines, logEvent, updateSession, warnedRecently, scopeOf, hash, fire, settle } from "./state.mjs";
import { nowThing, daysSinceDemo } from "./work.mjs";
import { recallDropped } from "./parked.mjs";
import { SHELL_TOOLS, WRITE_TOOLS, PATCH_TOOLS, INSTALL_CMD, segments, expandHome, commandOf, writeTargets } from "./commands.mjs";
import { insideBets, ALWAYS_OK } from "./scope.mjs";
import { LEGACY_HEAVY, isHeavyCommand, runningHeavy, lockedHeavy, heavyLockDir } from "./heavy.mjs";
import { legacyCheck, detect, commandWords } from "./guard.mjs";
import { lex } from "./shell.mjs";

// An open-adhd command that answers a pull note or a dropped recall, and the outcome it records.
const PULL_ACTION = /\bopen-?adhd(\.mjs)?["']?\s+(now|notnow|triage|park|drop)\b/;
const PULL_OUTCOME = { park: "parked", notnow: "parked", drop: "dropped" };
const CONFIRM_MARK = /#\s*open-adhd:confirmed\s+.+$/;
const READ_ONLY_HEAD = /^\s*(sudo\s+)?(grep|rg|pgrep|pkill|ps|ls|cat|echo|printf|head|tail|sed|awk|which|man|wc|less|kill)\b/;
// The pre-tool check answers within this time (the hook allows 5 s); a heavy state still unknown then blocks.
const CHECK_MS = 3500;
// A PowerShell escape (`t, `n, `$ …) or line continuation, which a bash reader takes for an unclosed backtick.
const PS_ESCAPE = /`(?:[0abefnrtv$"'`]|\r?$)/m;

/**
 * Shell guard verdict: the original text check first (its block stands, except that for bash grammar a kill-switch
 * name used only as text is not blocked for the name: guard.mjs switchMentionOnly, on `read()`), then, for bash
 * grammar, the new detections on one reading of the command (`read()`). `host` is "bash", "powershell" (the
 * original check only) or "" (unknown: text with PowerShell escapes is not refused as unreadable). Returns null or
 * { rule, what, target }. A command the guard fails to read, or an error in either check, blocks, never passes.
 */
function shellBlock(cmd, cwd, root, host, read) {
  let legacy = null;
  try {
    legacy = legacyCheck(cmd, cwd, root, host === "powershell" ? null : read);
    if (legacy || host === "powershell") return legacy;
    return detect(cmd, cwd, root, read(), {}, host === "" && PS_ESCAPE.test(cmd)) || null;
  } catch (e) {
    try { logEvent(root, { rule: "guard-error", message: String(e && e.message).slice(0, 200) }); } catch {}
    return legacy || { rule: "unknown", what: "a command the guard could not read" };
  }
}
/** The command text of a shell-like tool call, or "" (writes and patches carry no command). Reads no file. */
export function shellCommand(tName, input) {
  return !PATCH_TOOLS.test(tName) && (SHELL_TOOLS.test(tName) || !WRITE_TOOLS.test(tName)) ? commandOf(input) : "";
}
function blockText(v) {
  if (v.rule === "killswitch") return t("killSwitchBlock");
  if (v.rule === "forbidden-delete") return t("forbiddenDeleteBlock", { target: v.target });
  if (v.rule === "unknown") return t("unknownTargetBlock", { what: v.what });
  return t("irreversibleBlock", { what: v.what, target: v.target || "<target>" });
}
/** The block of a shell call whose check failed: no error lets a shell call through. Never throws. */
export const GUARD_FAILED = "open-adhd — the guard failed while checking this command, so it is blocked.";
function failedShell(cwd, e) {
  try { logEvent(scopeOf(cwd), { rule: "guard-error", message: String(e && e.message).slice(0, 200) }); } catch {}
  try { return { block: blockText({ rule: "unknown", what: "a command the guard could not check" }) }; } catch { return { block: GUARD_FAILED }; }
}

/**
 * Counts a finished call in its session: the failure streak and the calls since the last commit. Rows are written in
 * any repo; the loop warning is given only in an open-adhd root, as before.
 */
export function recordToolResult({ tool = "", input = {}, error = "", cwd = process.cwd(), session = "" } = {}) {
  try {
    const scope = scopeOf(cwd, session);
    const root = scope.root;
    if (isOff(root)) return {};
    const tName = String(tool);
    const cmd = SHELL_TOOLS.test(tName) ? commandOf(input) : "";
    const hasError = !!error && String(error).trim().length > 0;
    const sigNow = cmd ? normalizeCommandSig(cmd) || tName : "";
    if (cmd) {
      settle(scope, ["loop"], (item) => item.key === sigNow ? (hasError ? "repeated" : "recovered") : "changed");
      const act = hasError ? null : cmd.match(PULL_ACTION);
      if (act) settle(scope, ["pull", "recall"], () => PULL_OUTCOME[act[2]] || "acted");
    }

    let loopWarn = "", fired = null;
    updateSession(scope, (ses) => {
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
          if (count >= 3 && root) {
            loopWarn = t("failureLoopWarn", { sig, count });
            fired = { rule: "tool-failure", tool: tName, sig, count };
          } else logEvent(scope, { rule: "tool-failure", tool: tName, sig, count });
        } else {
          if (ses.failureStreak?.count) logEvent(scope, { rule: "tool-success", tool: tName, sig });
          ses.failureStreak = { sig: "", count: 0, lastAt: ts() };
        }
      }
    });
    // The warned failure is a fired row (written after the session update, which fire() updates too).
    if (fired) fire(scope, "loop", fired, fired.sig);
    return loopWarn ? { warn: loopWarn } : {};
  } catch {
    return {};
  }
}

/**
 * Returns { block?: string, warn?: string } for one tool call. Never throws. The call is classified first, before any
 * work that can fail: for a shell call any error blocks (only a pass of the checks lets it through); any other call
 * fails open. A call whose command cannot be read counts as a shell call.
 * Pass `blocksOnly: true` in PreToolUse so soft warnings are not consumed before PostToolUse.
 */
export function evaluateToolCall({ tool = "", input = {}, cwd, blocksOnly = false, session = "" } = {}) {
  const deadline = Date.now() + CHECK_MS;
  let tName, cmd;
  try {
    tName = String(tool);
    cmd = shellCommand(tName, input);
  } catch (e) {
    return failedShell(cwd, e);
  }
  if (cmd) {
    try {
      return shellCall(tName, cmd, cwd ?? process.cwd(), blocksOnly, deadline, session);
    } catch (e) {
      return failedShell(cwd, e);
    }
  }
  try {
    return otherCall(tName, input, cwd ?? process.cwd(), blocksOnly, session);
  } catch (e) {
    try { logEvent(scopeOf(cwd), { rule: "guard-error", message: String(e && e.message).slice(0, 200) }); } catch {}
    return {};
  }
}

/** A shell call: block, warn or {} (pass). Any error it throws blocks the call (evaluateToolCall). */
/**
 * In the pre-tool check (blocksOnly) a call first settles the open blocks of its session, and a block it gets is a
 * fired row; elsewhere a block is a plain row. Records never change a verdict: fire, settle and logEvent never throw.
 */
function recorder(scope, blocksOnly, key, confirmed) {
  if (blocksOnly) settle(scope, ["block"], (item) => item.key === key ? (confirmed ? "confirmed-rerun" : "retried") : "");
  return (ev) => (blocksOnly ? fire(scope, "block", ev, key) : logEvent(scope, ev));
}

function shellCall(tName, cmd, cwd, blocksOnly, deadline, session) {
  const scope = scopeOf(cwd, session);
  const root = scope.root;
  if (isOff(root)) return {};
  const record = recorder(scope, blocksOnly, hash(cmd.replace(CONFIRM_MARK, "").trim()), CONFIRM_MARK.test(cmd));
  const host = /^powershell$/i.test(tName) ? "powershell" : /^bash$/i.test(tName) ? "bash" : "";
  // One reading of the command, made when first needed; a reader error is thrown to the check that asked for it.
  let lx;
  const read = () => (lx ??= lex(cmd));
  const verdict = shellBlock(cmd, cwd, root, host, read);
  if (verdict) {
    const rule = verdict.rule === "unknown" ? "irreversible" : verdict.rule;
    record(rule === "killswitch" ? { rule, tool: tName } : rule === "forbidden-delete" ? { rule, target: verdict.target } : { rule, what: verdict.what });
    return { block: blockText(verdict) };
  }
  // Until a command is known not to be heavy, an error blocks it, as the original check could have.
  try {
    const legacyHeavy = segments(cmd).parts.some((seg) => !READ_ONLY_HEAD.test(seg) && LEGACY_HEAVY.some((re) => re.test(seg))) && !/\bopen-?adhd(\.mjs)?["']?\s+heavy\s+run\b/.test(cmd);
    // The original forms keep the original check (lock or process list); forms only the new reader sees block only on the lock.
    if (legacyHeavy || (host !== "powershell" && commandWords(cmd, read()).some((words) => isHeavyCommand(words)))) {
      const live = legacyHeavy ? runningHeavy(process.pid, deadline) : lockedHeavy(deadline);
      if (live) {
        record({ rule: "heavy-block" });
        if (live.lockUnreadable) return { block: t("heavyLockBlock", { path: heavyLockDir() }) };
        return { block: live.unavailable ? t("heavyScanBlock") : t("heavyBlock", { pid: live.pid, cmd: String(live.cmd).slice(0, 80) }) };
      }
      if (!blocksOnly && root && !warnedRecently(scope, "heavy")) return { warn: t("heavyWarn") };
    }
  } catch (e) {
    try { logEvent(scope, { rule: "guard-error", message: String(e && e.message).slice(0, 200) }); } catch {}
    return { block: t("heavyScanBlock") };
  }
  // An install naming an idea dropped in this repo says so, in any repo (once per session and idea).
  const recall = !blocksOnly && INSTALL_CMD.test(cmd) ? recallDropped(scope, cmd, "install") : null;
  if (recall) return { warn: recall.model };
  if (!blocksOnly && INSTALL_CMD.test(cmd) && root && !warnedRecently(scope, "install:" + cmd.slice(0, 60))) {
    fire(scope, "pull", { rule: "install-pull" });
    return { warn: t("installWarn", { now: nowThing(scope) || t("none") }) };
  }
  return {};
}

/** A write, patch or other call: block (kill switch, ship freeze), warn or {}. Errors fail open (evaluateToolCall). */
function otherCall(tName, input, cwd, blocksOnly, session) {
  const scope = scopeOf(cwd, session);
  const root = scope.root;
  if (isOff(root)) return {};
  const targets = writeTargets(tName, input);
  if (!targets.length) return {};
  const record = recorder(scope, blocksOnly, hash(tName + "\0" + targets.map((w) => path.resolve(cwd, expandHome(w.path))).join("\0")), false);
  for (const w of targets) {
    const abs = path.resolve(cwd, expandHome(w.path));
    if (/(^|\/)\.openadhd\/off$/.test(abs) || abs === path.join(os.homedir(), ".openadhd", "off")) {
      record({ rule: "killswitch", tool: tName });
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
      record({ rule: "ship-freeze", path: rel });
      return { block: t("shipFreezeBlock", { rel }) };
    }
    if (blocksOnly) continue;
    if (inside === false) outside.push(rel);
    if (inside === null && STAGES.indexOf(s.stage) <= 1 && !active.length && !warnedRecently(scope, "nobet")) {
      return { warn: t("noBetWarn") };
    }
  }
  if (blocksOnly) return {};
  const fresh = outside.filter((rel) => !warnedRecently(scope, "scope:" + rel));
  if (fresh.length) {
    logEvent(scope, { rule: "scope-warn", paths: fresh });
    return { warn: t("scopeWarn", { paths: fresh.slice(0, 3).join(", "), bets: active.map((b) => b.id).join(", ") }) };
  }
  return {};
}

export function stopReminders(cwd = process.cwd(), session = "") {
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
    if (!nowThing({ root, cwd, session })) out.push(t("stopNoNow"));
    if (["prove", "ship"].includes(s.stage) && daysSinceDemo(root) > 7) out.push(t("stopNoDemo"));
    return out.length ? "[open-adhd] " + out.join(" ") : "";
  } catch {
    return "";
  }
}
