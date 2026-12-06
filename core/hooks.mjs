// open-adhd core · hook protocols (Claude Code / Codex, Antigravity). Split out of openadhd.mjs; the entry file re-exports everything here.
import fs from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import { t } from "./i18n.mjs";
import { findRoot, kpath, isOff, logEvent, updateSession, queueNudge, drainNudges } from "./state.mjs";
import { nowThing } from "./work.mjs";
import { compass, compassHash } from "./compass.mjs";
import { looksLikePull } from "./commands.mjs";
import { recordToolResult, evaluateToolCall, stopReminders, textVerdict } from "./policy.mjs";

// The pre-tool hook answers by this time after the process started (the hook allows 5 s), whatever the check is doing.
const HOOK_MS = 4000;
const CHECK = `const m = await import(${JSON.stringify(import.meta.url)});
const [format] = process.argv.slice(1);
const out = (format === "agy" ? m.hookResponseAgy : m.hookResponse)("PreToolUse", m.readStdin());
process.stdout.write(JSON.stringify(out ?? null));`;

// ---------- hook protocol: Claude Code & Codex ----------
export function readStdin() {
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

/**
 * PreToolUse for the hook command, answered within HOOK_MS. The original text verdict is read first, as before; a
 * shell command it passes is checked (lexing, detection, lock and ps) in a child process, which is killed and not
 * waited for when the time runs out: the call is then denied.
 */
export async function boundedPreToolUse(format, payload = {}) {
  const agy = format === "agy";
  const respond = () => (agy ? hookResponseAgy : hookResponse)("PreToolUse", payload);
  const tc = agy ? payload.toolCall || {} : { name: payload.tool_name, args: payload.tool_input };
  const cwd = payload.cwd || (agy && Array.isArray(payload.workspacePaths) && payload.workspacePaths[0]) || process.cwd();
  if (!textVerdict({ tool: tc.name, input: tc.args || {}, cwd }).shell) return respond();
  const deny = () => {
    const reason = t("guardTimeoutBlock");
    return agy ? { decision: "deny", reason } : { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } };
  };
  return new Promise((resolve) => {
    let out = "", done = false;
    const child = spawn(process.execPath, ["--input-type=module", "-e", CHECK, agy ? "agy" : "claude"], { stdio: ["pipe", "pipe", "ignore"] });
    const finish = (v) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.kill("SIGKILL");
      child.unref();
      child.stdin.destroy();
      child.stdout.destroy();
      resolve(v);
    };
    const timer = setTimeout(() => finish(deny()), Math.max(0, HOOK_MS - performance.now()));
    child.once("error", () => finish(deny()));
    child.stdout.on("data", (d) => { out += d; });
    child.once("close", (code) => { try { finish(code === 0 ? JSON.parse(out) : deny()); } catch { finish(deny()); } });
    child.stdin.once("error", () => {});
    child.stdin.end(JSON.stringify(payload));
  });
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
