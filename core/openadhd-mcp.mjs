#!/usr/bin/env node
// open-adhd-mcp: zero-dependency, 100% local stdio JSON-RPC 2.0 MCP server.
// Two compact tools (openadhd_state, openadhd_act) instead of dozens of fine-grained CRUD schemas.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import * as core from "./openadhd.mjs";
import { t } from "./i18n.mjs";

const PROTOCOL_VERSION = "2025-03-26";

const TOOLS = [
  {
    name: "openadhd_state",
    description:
      "Read compact open-adhd workspace snapshot in one call: compass, north star, active NOW, active/queued bets, behavioral patterns, and optional repo check.",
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
    description: "Execute one typed open-adhd state mutation. Select an action and supply its documented params.",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        cwd: { type: "string", description: "Workspace directory (defaults to server cwd)" },
        action: {
          type: "string",
          enum: [
            "init", "set", "now", "now_close", "notnow", "triage",
            "bet_add", "bet_done", "bet_drop", "lesson",
          ],
        },
        params: {
          type: "object",
          description: [
            "Arguments by action (? means optional):",
            "init {name?, northStar?}; set {key: north|who|pain|promise|nongoal|channel|budget, value};",
            "now {thing}; now_close {did?: boolean (true = done, false = not done; defaults to false), output?, thread? (thread ID)};",
            "notnow {idea}; triage {what, verdict: now|notnow|never, why?};",
            "bet_add {title, paths?: string[], weeks?: number (default 2)}; bet_done / bet_drop {id};",
            "lesson {mistake, rule}. Unless a type is specified, pass strings (use a number for the budget value).",
          ].join(" "),
        },
      },
      additionalProperties: false,
    },
  },
];

// Removed with Code Mode: the tool and the four resources fail with one line that names the replacement.
const codemodeGone = () => t("mcpCodemodeGone");
// The thread scope of an MCP call: the Claude Code session it runs in, when the host passes one in the environment,
// so a call never replaces or closes another session's live thread (thread.mjs).
const nowScope = (root) => ({ root, cwd: root, session: process.env.CLAUDE_CODE_SESSION_ID || "" });
function requireRoot(cwd) {
  const root = core.findRoot(cwd || process.cwd());
  if (!root) throw new Error("No open-adhd state found in this workspace. Run openadhd_act(action='init') first.");
  return root;
}

// What a folded action points to: closing the thread (now_close), as in the CLI.
const FOLDED = { verdict: "mcpFoldedVerdict", decide: "mcpFoldedDecide", demo: "mcpFoldedDemo" };
// Stages and gates were removed; the call fails with the same line as the CLI.
const removedStages = (what) => t("removedStages", { what });

function handleAct({ cwd = process.cwd(), action, params = {} } = {}) {
  const dir = cwd || process.cwd();
  if (action === "init") {
    const r = core.init(dir, { name: params.name, northStar: params.northStar });
    return { ok: true, result: r, compass: core.compass(r.root) };
  }
  // Removed actions answer before the repo is looked up.
  if (action === "gate_tick" || action === "stage_next") throw new Error(removedStages(action));
  if (FOLDED[action]) throw new Error(t("removedFolded", { what: action, use: t(FOLDED[action]) }));
  if (action === "set" && (params.key === "stage" || params.key === "freeze")) throw new Error(removedStages(`set ${params.key}`));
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
    case "lesson": {
      const count = core.lesson(root, String(params.mistake || ""), String(params.rule || ""));
      result = { count };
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
          capabilities: { tools: {} },
          serverInfo: { name: "open-adhd-mcp", version: core.VERSION },
        },
      };
    }
    if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
    if (method === "tools/list") return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
    if (method === "resources/list") return { jsonrpc: "2.0", id, result: { resources: [] } };
    if (method === "resources/read") return { jsonrpc: "2.0", id, error: { code: -32602, message: codemodeGone() } };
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
        throw new Error(codemodeGone());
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
