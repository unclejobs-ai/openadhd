#!/usr/bin/env node
// open-adhd-mcp: zero-dependency, 100% local stdio JSON-RPC 2.0 MCP server.
// Code-Mode-first: exposes 3 compact tools (openadhd_state, openadhd_act, openadhd_codemode)
// and 4 resources instead of dozens of fine-grained CRUD schemas.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import readline from "node:readline";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as core from "./openadhd.mjs";

const PROTOCOL_VERSION = "2025-03-26";
const MAX_OUTPUT_BYTES = 8192;

const TOOLS = [
  {
    name: "openadhd_state",
    description:
      "Read compact open-adhd workspace snapshot in one call: compass, stage, north star, active NOW, active/queued bets, gate status, behavioral patterns, and optional repo check.",
    inputSchema: {
      type: "object",
      properties: {
        cwd: { type: "string", description: "Workspace directory (defaults to server cwd)" },
        includeCheck: { type: "boolean", description: "Include full repo health check (default false)" },
        includePatterns: { type: "boolean", description: "Include adaptive behavioral pattern analysis (default true)" },
        lang: { type: "string", enum: ["en", "ko"], description: "Override output locale" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "openadhd_act",
    description:
      "Execute one typed, receipt-audited open-adhd state mutation (init, set, now, now_close, notnow, triage, bet_add, bet_done, bet_drop, decide, verdict, demo, lesson, gate_tick, stage_next).",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        cwd: { type: "string", description: "Workspace directory (defaults to server cwd)" },
        action: {
          type: "string",
          enum: [
            "init", "set", "now", "now_close", "notnow", "triage",
            "bet_add", "bet_done", "bet_drop", "decide", "verdict",
            "demo", "lesson", "gate_tick", "stage_next",
          ],
        },
        params: { type: "object", description: "Action-specific arguments" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "openadhd_codemode",
    description:
      "Run a short read-only JavaScript expression/program inside an isolated vm sandbox (<=2000ms, no fs/process/net) with a typed `adhd` API (`state()`, `compass()`, `patterns()`, `check()`, `gate()`, `logs(kind, limit)`, `notnow()`, `refs()`, `git.status()`, `git.diffFiles()`, `git.branches()`, `matchPaths(files, globs)`). Return only the distilled JSON summary (capped at 8KB).",
    inputSchema: {
      type: "object",
      required: ["code"],
      properties: {
        cwd: { type: "string", description: "Workspace directory (defaults to server cwd)" },
        code: { type: "string", description: "JavaScript body that returns a JSON-serializable result (use `return ...`)" },
        timeoutMs: { type: "number", description: "Sandbox timeout in ms (100..2000, default 1000)" },
      },
      additionalProperties: false,
    },
  },
];

const RESOURCES = [
  { uri: "open-adhd://compass", name: "open-adhd Compass", mimeType: "text/plain", description: "Compact 3-4 line workspace compass with active pattern signal." },
  { uri: "open-adhd://patterns", name: "open-adhd Behavioral Patterns", mimeType: "application/json", description: "Adaptive behavioral pattern signals and 14-day builder rhythm." },
  { uri: "open-adhd://state", name: "open-adhd State Snapshot", mimeType: "application/json", description: "Full structured open-adhd status snapshot." },
  { uri: "open-adhd://notnow", name: "open-adhd NOT NOW List", mimeType: "text/markdown", description: "Parked ideas and pulls awaiting weekly sweep." },
];

function gitRun(root, args) {
  try {
    return execFileSync("git", ["-C", root, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 8 << 20,
    });
  } catch (e) {
    return e.stdout ? String(e.stdout) : "";
  }
}

function readTextSafe(file) {
  try { return fs.readFileSync(file, "utf8"); } catch { return ""; }
}

function requireRoot(cwd) {
  const root = core.findRoot(cwd || process.cwd());
  if (!root) throw new Error("No open-adhd state found in this workspace. Run openadhd_act(action='init') first.");
  return root;
}

// The thread scope of an MCP call: the Claude Code session it runs in, when the host passes one in the environment,
// so a call never replaces or closes another session's live thread (thread.mjs).
const nowScope = (root) => ({ root, cwd: root, session: process.env.CLAUDE_CODE_SESSION_ID || "" });
// NOT NOW = the repo's open parked items (parked.mjs), one "- <day> <idea>" line each, as notnow.md used to list them.
const notNowLines = (root) => core.openParked({ root, cwd: root, session: "" }).map((it) => `- ${String(it.at || "").slice(0, 10)} ${it.text}`);
function appendAudit(root, entry) {
  core.logEvent(root, entry);
}

function truncateJson(str) {
  if (Buffer.byteLength(str, "utf8") <= MAX_OUTPUT_BYTES) return { text: str, truncated: false };
  // Binary-search largest UTF-8 safe prefix whose JSON-encoded wrapper stays strictly <= MAX_OUTPUT_BYTES.
  let lo = 0;
  let hi = Math.min(str.length, MAX_OUTPUT_BYTES);
  let best = JSON.stringify({ truncated: true, maxBytes: MAX_OUTPUT_BYTES, preview: "" });
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    // Avoid splitting a UTF-16 surrogate pair
    const end = mid > 0 && mid < str.length && str.charCodeAt(mid - 1) >= 0xd800 && str.charCodeAt(mid - 1) <= 0xdbff ? mid - 1 : mid;
    const candidate = JSON.stringify({ truncated: true, maxBytes: MAX_OUTPUT_BYTES, preview: str.slice(0, end) });
    if (Buffer.byteLength(candidate, "utf8") <= MAX_OUTPUT_BYTES) {
      best = candidate;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return { text: best, truncated: true };
}

/**
 * Execute read-only agent JS inside a zero-host-reference node:vm sandbox.
 * Only a primitive JSON string crosses into the guest realm, making prototype/constructor
 * escapes to host process/fs/require impossible.
 */
export function runCodeMode({ cwd = process.cwd(), code = "", timeoutMs = 1000 } = {}) {
  const root = requireRoot(cwd);
  if (core.isOff(root)) throw new Error("open-adhd is disabled via kill switch.");
  const src = String(code || "").trim();
  if (!src) throw new Error("code must be a non-empty JavaScript string.");
  if (src.length > 16384) throw new Error("code exceeds 16KB limit.");
  if (/\bimport\s*\(/.test(src)) throw new Error("codemode error: dynamic import() is not allowed in sandbox.");

  const timeout = Math.max(100, Math.min(2000, Number(timeoutMs) || 1000));
  const started = Date.now();

  const needCheck = /\b(check|gate)\b/.test(src);
  const needGitDiff = /\bdiffFiles\b/.test(src);
  const needGitBranches = /\bbranches\b/.test(src);
  const needLogs = /\blogs\b/.test(src);

  const logsData = {};
  if (needLogs) {
    for (const kind of ["events", "now", "triage", "demos", "decisions", "lessons"]) {
      logsData[kind] = core.readLogs(root, kind, 200);
    }
  }

  const stateObj = core.load(root);
  const gatesByStage = {};
  if (needCheck) {
    for (const st of [...core.STAGES, stateObj.stage]) {
      if (st && !gatesByStage[st]) gatesByStage[st] = core.gate(root, st);
    }
  }

  const statusLines = gitRun(root, ["status", "--porcelain"]).split("\n").filter(Boolean);
  let diffFilesList = [];
  if (needGitDiff) {
    const trackedDiff = gitRun(root, ["diff", "--name-only", "HEAD"]).split("\n").filter(Boolean);
    const porcelainPaths = statusLines.map((l) => l.slice(3).split(" -> ").pop().replace(/^"|"$/g, "")).filter(Boolean);
    diffFilesList = [...new Set([...trackedDiff, ...porcelainPaths])];
  }

  const dataPayload = {
    root,
    state: stateObj,
    compass: core.compass(root),
    patterns: core.analyzePatterns(root),
    check: needCheck ? core.check(root) : null,
    gates: gatesByStage,
    logs: logsData,
    notnow: notNowLines(root),
    refs: readTextSafe(path.join(root, ".openadhd", "refs.md")),
    git: {
      status: statusLines,
      diffFiles: diffFilesList,
      branches: needGitBranches ? gitRun(root, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]).split("\n").filter(Boolean) : [],
    },
  };

  // Pure guest-realm context: zero host objects/functions exposed, eval/new Function disabled, isolated microtask queue.
  const sandbox = Object.create(null);
  sandbox.__DATA_JSON__ = JSON.stringify(dataPayload);
  const ctx = vm.createContext(sandbox, {
    name: "open-adhd-codemode",
    codeGeneration: { strings: false, wasm: false },
    microtaskMode: "afterEvaluate",
  });

  const guestProgram = `
"use strict";
(() => {
  try { delete globalThis.Promise; } catch {}
  const __D = JSON.parse(__DATA_JSON__);
  delete globalThis.__DATA_JSON__;
  const clone = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
  const globToRe = (g) => {
    const esc = String(g).replace(/[.+^$()|[\\]\\\\{}]/g, "\\\\$&").replace(/\\*\\*/g, "\\u0000").replace(/\\*/g, "[^/]*").replace(/\\u0000/g, ".*");
    return new RegExp("^" + esc + (String(g).endsWith("/") ? ".*" : "(/.*)?") + "$");
  };
  const adhd = Object.freeze({
    state: () => clone(__D.state),
    compass: () => __D.compass,
    patterns: () => clone(__D.patterns),
    check: () => clone(__D.check),
    gate: (stage) => clone(__D.gates[stage || __D.state.stage] || null),
    logs: (kind, limit = 50) => {
      const arr = __D.logs[kind] || [];
      const n = Math.max(1, Math.min(200, Number(limit) || 50));
      return clone(arr.slice(-n));
    },
    notnow: () => clone(__D.notnow),
    refs: () => __D.refs,
    git: Object.freeze({
      status: () => clone(__D.git.status),
      diffFiles: () => clone(__D.git.diffFiles),
      branches: () => clone(__D.git.branches),
    }),
    matchPaths: (files, globs) => {
      const res = (globs || []).map(globToRe);
      const inside = [], outside = [];
      for (const f of (files || [])) {
        const norm = String(f).replace(/^\\.\\//, "");
        if (!res.length || res.some((re) => re.test(norm))) inside.push(norm);
        else outside.push(norm);
      }
      return { inside, outside };
    },
  });
  const __run = (adhd) => {\n${src}\n};
  const __res = __run(adhd);
  if (__res && typeof __res.then === "function") {
    if (typeof __res.catch === "function") __res.catch(() => {});
    throw new Error("async/Promise returns are not supported in codemode");
  }
  return JSON.stringify(__res === undefined ? null : __res);
})();
`;

  try {
    const raw = vm.runInContext(guestProgram, ctx, { timeout, filename: "open-adhd-codemode.js" });
    const ms = Date.now() - started;
    appendAudit(root, { rule: "codemode", ok: true, ms });
    const out = truncateJson(typeof raw === "string" ? raw : "null");
    return { ok: true, ms, truncated: out.truncated, result: JSON.parse(out.text) };
  } catch (e) {
    const ms = Date.now() - started;
    appendAudit(root, { rule: "codemode", ok: false, ms });
    throw new Error(`codemode error: ${e.message}`);
  }
}

function handleAct({ cwd = process.cwd(), action, params = {} } = {}) {
  const dir = cwd || process.cwd();
  if (action === "init") {
    const r = core.init(dir, { name: params.name, northStar: params.northStar, stage: params.stage });
    return { ok: true, result: r, compass: core.compass(r.root) };
  }
  const root = requireRoot(dir);
  if (core.isOff(root)) throw new Error("open-adhd is disabled via kill switch.");
  let result = null;
  switch (action) {
    case "set": {
      const s = core.load(root);
      const { key, value } = params;
      if (key === "north") s.northStar.sentence = String(value || "");
      else if (["who", "pain", "promise"].includes(key)) s.northStar[key] = String(value || "");
      else if (key === "nongoal") s.nonGoals.push(String(value || ""));
      else if (key === "channel") s.channel = String(value || "");
      else if (key === "budget") s.budget = Math.max(1, Number(value) || 1);
      else if (key === "stage") {
        if (![...core.STAGES, "stopped"].includes(value)) throw new Error(`Invalid stage: ${value}`);
        core.decide(root, { question: "direct stage change", chose: value, why: String(params.why || "openadhd_act set stage"), from: s.stage });
        s.stage = value;
      } else if (key === "freeze") s.freezeInShip = value !== false && value !== "off";
      else throw new Error("Unsupported set key");
      fs.writeFileSync(path.join(root, ".openadhd", "state.json"), JSON.stringify(s, null, 2) + "\n");
      result = { key, value };
      break;
    }
    case "now": {
      if (!params.thing) throw new Error("params.thing is required");
      core.setNow(nowScope(root), String(params.thing));
      result = { now: core.nowThing(nowScope(root)) };
      break;
    }
    case "now_close": {
      core.closeNow(nowScope(root), Boolean(params.did), String(params.output || ""), String(params.thread || ""));
      result = { closed: true, did: Boolean(params.did), output: String(params.output || "") };
      break;
    }
    case "notnow": {
      if (!params.idea) throw new Error("params.idea is required");
      core.notNow(root, String(params.idea));
      result = { parked: String(params.idea) };
      break;
    }
    case "triage": {
      core.triage(root, String(params.what || ""), String(params.verdict || ""), String(params.why || ""));
      result = { what: params.what, verdict: params.verdict, now: core.nowThing(root) || null };
      break;
    }
    case "bet_add": {
      const id = core.betAdd(root, String(params.title || ""), Array.isArray(params.paths) ? params.paths : [], Number(params.weeks) || 2);
      result = core.load(root).bets.find((b) => b.id === id);
      break;
    }
    case "bet_done":
    case "bet_drop": {
      const next = core.betDone(root, String(params.id || ""), action === "bet_done" ? "done" : "dropped");
      result = { id: params.id, status: action === "bet_done" ? "done" : "dropped", nextActive: next };
      break;
    }
    case "decide": {
      if (!params.chose || !params.why) throw new Error("params.chose and params.why are required");
      result = core.decide(root, {
        question: String(params.question || ""),
        options: Array.isArray(params.options) ? params.options : [],
        chose: String(params.chose),
        why: String(params.why),
        undo: String(params.undo || ""),
      });
      break;
    }
    case "verdict": {
      const stage = core.verdict(root, String(params.verdict || ""), String(params.why || ""));
      result = { verdict: params.verdict, stage };
      break;
    }
    case "demo": {
      if (!params.what) throw new Error("params.what is required");
      core.demo(root, String(params.what));
      result = { demo: String(params.what) };
      break;
    }
    case "lesson": {
      const count = core.lesson(root, String(params.mistake || ""), String(params.rule || ""));
      result = { count };
      break;
    }
    case "gate_tick": {
      core.gateTick(root, String(params.id || ""), String(params.evidence || ""), params.stage);
      result = { id: params.id, ticked: true };
      break;
    }
    case "stage_next": {
      const stage = core.stageNext(root, { force: Boolean(params.force), why: String(params.why || "") });
      result = { stage };
      break;
    }
    default:
      throw new Error(`Unknown action: ${action}`);
  }
  return { ok: true, result, compass: core.compass(root) };
}

export function handleRequest(req) {
  if (!req || typeof req !== "object" || Array.isArray(req)) {
    return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } };
  }
  const { id, method, params = {} } = req;
  // Notifications have no id and expect no response.
  if (method === "notifications/initialized" || id === undefined) return null;

  try {
    if (method === "initialize") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {}, resources: {} },
          serverInfo: { name: "open-adhd-mcp", version: core.VERSION },
        },
      };
    }
    if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
    if (method === "tools/list") return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
    if (method === "resources/list") return { jsonrpc: "2.0", id, result: { resources: RESOURCES } };
    if (method === "resources/read") {
      const uri = String(params.uri || "");
      const root = requireRoot(process.cwd());
      let text = "";
      let mimeType = "application/json";
      if (uri === "open-adhd://compass") { text = core.compass(root); mimeType = "text/plain"; }
      else if (uri === "open-adhd://patterns") { text = JSON.stringify(core.analyzePatterns(root), null, 2); }
      else if (uri === "open-adhd://state") { text = JSON.stringify(core.statusSnapshot(root, { includePatterns: true }), null, 2); }
      else if (uri === "open-adhd://notnow") { text = ["# NOT NOW", "", ...notNowLines(root)].join("\n") + "\n"; mimeType = "text/markdown"; }
      else return { jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown resource URI: ${uri}` } };
      return { jsonrpc: "2.0", id, result: { contents: [{ uri, mimeType, text }] } };
    }
    if (method === "tools/call") {
      const { name, arguments: args = {} } = params;
      let data;
      if (name === "openadhd_state") {
        const root = requireRoot(args.cwd);
        data = core.statusSnapshot(root, {
          includeCheck: Boolean(args.includeCheck),
          includePatterns: args.includePatterns !== false,
          lang: args.lang,
        });
      } else if (name === "openadhd_act") {
        data = handleAct(args);
      } else if (name === "openadhd_codemode") {
        data = runCodeMode(args);
      } else {
        return { jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown tool: ${name}` } };
      }
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
          isError: false,
        },
      };
    }
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
  } catch (e) {
    if (method === "tools/call") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify({ ok: false, error: e.message }) }],
          isError: true,
        },
      };
    }
    return { jsonrpc: "2.0", id, error: { code: -32000, message: e.message } };
  }
}

export function startServer() {
  // Never let a stray rejection crash the local stdio MCP server.
  process.on("unhandledRejection", () => {});
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let req;
    try {
      req = JSON.parse(trimmed);
    } catch {
      process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }) + "\n");
      return;
    }
    const res = handleRequest(req);
    if (res) process.stdout.write(JSON.stringify(res) + "\n");
  });
}

const isMain = (() => {
  try { return !!process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
})();
if (isMain) startServer();
