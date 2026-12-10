import "./fixture-env.test.mjs";
process.env.OPENADHD_LANG = "en";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as k from "./openadhd.mjs";
import { handleRequest } from "./openadhd-mcp.mjs";

const MCP_BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), "openadhd-mcp.mjs");

function repo() {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "open-adhd-mcp-")));
  execFileSync("git", ["init", "-q", d]);
  k.init(d, { name: "mcp-demo" });
  return d;
}

function sendRpc(cwd, messages, [command, ...args] = [process.execPath, MCP_BIN]) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (c) => { out += c.toString("utf8"); });
    child.stderr.on("data", (c) => { err += c.toString("utf8"); });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(`MCP exited ${code}: ${err}`));
      const lines = out.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
      resolve(lines);
    });
    for (const m of messages) child.stdin.write(JSON.stringify(m) + "\n");
    child.stdin.end();
  });
}

test("MCP stdio handshake: initialize, tools/list (exactly 2 tools), no resources", async () => {
  const d = repo();
  const res = await sendRpc(d, [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
    { jsonrpc: "2.0", method: "notifications/initialized" },
    { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
    { jsonrpc: "2.0", id: 3, method: "resources/list", params: {} },
    { jsonrpc: "2.0", id: 4, method: "resources/read", params: { uri: "open-adhd://compass" } },
  ]);
  assert.equal(res.length, 4, "notification produces no response");
  assert.equal(res[0].result.serverInfo.name, "open-adhd-mcp");
  assert.deepEqual(
    res[1].result.tools.map((t) => t.name),
    ["openadhd_state", "openadhd_act"],
  );
  assert.deepEqual(res[0].result.capabilities, { tools: {} }, "no resources capability");
  assert.deepEqual(res[2].result.resources, []);
  assert.equal(res[3].error.message, "openadhd_codemode and the open-adhd:// resources were removed: call openadhd_state for the snapshot, or run the open-adhd CLI with --json (open-adhd status|patterns|parked|check --json).");
});

test("MCP tools/call: openadhd_act + openadhd_state end-to-end, and the removed codemode tool says so", async () => {
  const d = repo();
  const res = await sendRpc(d, [
    { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "openadhd_act", arguments: { cwd: d, action: "now", params: { thing: "Ship MCP server" } } } },
    { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "openadhd_act", arguments: { cwd: d, action: "bet_add", params: { title: "MCP", paths: ["core/**"], weeks: 2 } } } },
    { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "openadhd_act", arguments: { cwd: d, action: "triage", params: { what: "shiny-tool", verdict: "notnow", why: "stay focused" } } } },
    { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "openadhd_state", arguments: { cwd: d, includePatterns: true, lang: "en" } } },
    { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "openadhd_codemode", arguments: { cwd: d, code: "return adhd.state();" } } },
  ]);

  const actNow = JSON.parse(res[0].result.content[0].text);
  assert.equal(actNow.ok, true);
  assert.equal(actNow.result.now, "Ship MCP server");

  const stateSnap = JSON.parse(res[3].result.content[0].text);
  assert.equal(stateSnap.now, "Ship MCP server");
  assert.equal(stateSnap.activeBet.id, "B1");
  assert.ok(stateSnap.patterns);

  assert.equal(res[4].result.isError, true);
  assert.equal(JSON.parse(res[4].result.content[0].text).error, "openadhd_codemode and the open-adhd:// resources were removed: call openadhd_state for the snapshot, or run the open-adhd CLI with --json (open-adhd status|patterns|parked|check --json).");
});

test("MCP stdio survives a call to the removed codemode tool and an invalid JSON-RPC request", async () => {
  const d = repo();
  const res = await sendRpc(d, [
    123,
    { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "openadhd_codemode", arguments: { cwd: d, code: 'return import("node:fs");' } } },
    { jsonrpc: "2.0", id: 2, method: "ping", params: {} },
  ]);
  assert.equal(res[0].error.code, -32600);
  assert.equal(res[1].result.isError, true);
  assert.deepEqual(res[2].result, {}, "server must stay alive after the removed tool");
});

test("Claude Code plugin: MCP server is declared only in plugin.json and starts from the plugin root", async (t) => {
  const pluginRoot = path.resolve(path.dirname(MCP_BIN), "..");
  // A root .mcp.json is also read as this repo's project MCP config, where ${CLAUDE_PLUGIN_ROOT} is not expanded.
  assert.ok(!fs.existsSync(path.join(pluginRoot, ".mcp.json")), "no root .mcp.json");
  const manifest = JSON.parse(fs.readFileSync(path.join(pluginRoot, ".claude-plugin", "plugin.json"), "utf8"));
  const server = manifest.mcpServers?.["open-adhd"];
  assert.ok(server, "plugin.json declares mcpServers.open-adhd");
  const argv = [server.command, ...server.args].map((a) => a.replaceAll("${CLAUDE_PLUGIN_ROOT}", pluginRoot));
  const d = repo();
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  const [init] = await sendRpc(d, [{ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } } }], argv);
  assert.equal(init.id, 1);
  assert.ok(init.result?.serverInfo?.name, "initialize answered by the manifest's server");
});

test("openadhd_act: stage and gate actions fail with one line naming the replacement; the snapshot has no stage or gate", () => {
  const d = repo();
  const prev = process.cwd();
  const act = (action, params = {}) => handleRequest({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "openadhd_act", arguments: { cwd: d, action, params } } }).result;
  for (const [action, params, what] of [["gate_tick", { id: "ci", evidence: "x" }, "gate_tick"], ["stage_next", {}, "stage_next"], ["set", { key: "stage", value: "ship" }, "set stage"], ["set", { key: "freeze", value: "off" }, "set freeze"]]) {
    const r = act(action, params);
    assert.equal(r.isError, true, action);
    const { error } = JSON.parse(r.content[0].text);
    assert.equal(error, `open-adhd ${what} was removed: stages and gates are gone. For the checklist of where your product is, use /open-adhd:ship; for repo health, run \`open-adhd check\`.`);
  }
  assert.equal(handleRequest({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }).result.tools.find((t) => t.name === "openadhd_act").inputSchema.properties.action.enum.some((a) => /gate|stage/.test(a)), false);
  process.chdir(d);
  try {
    const snap = JSON.parse(handleRequest({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "openadhd_state", arguments: { cwd: d } } }).result.content[0].text);
    assert.equal(snap.stage, undefined);
    assert.equal(snap.gate, undefined);
  } finally { process.chdir(prev); }
});

test("openadhd_act: verdict, decide and demo are folded into closing the thread and fail with one line that says so", () => {
  const d = repo();
  const act = (action, params = {}) => handleRequest({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "openadhd_act", arguments: { cwd: d, action, params } } }).result;
  const lines = {
    verdict: "open-adhd verdict was removed: close the thread with action now_close (params: did, output, thread); the reason goes in output.",
    decide: "open-adhd decide was removed: put the reason in the output of now_close, or park or drop the idea with its reason.",
    demo: "open-adhd demo was removed: what you showed is the output of now_close.",
  };
  for (const [action, line] of Object.entries(lines)) {
    const r = act(action, { verdict: "stop", why: "x", chose: "A", what: "x" });
    assert.equal(r.isError, true, action);
    assert.equal(JSON.parse(r.content[0].text).error, line);
  }
  assert.equal(fs.existsSync(path.join(d, ".openadhd", "decisions.jsonl")), false, "init no longer creates the receipt files");
  assert.equal(fs.existsSync(path.join(d, ".openadhd", "demos.jsonl")), false);
  const enum_ = handleRequest({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }).result.tools.find((x) => x.name === "openadhd_act").inputSchema.properties.action.enum;
  assert.deepEqual(enum_, ["init", "set", "now", "now_close", "notnow", "triage", "bet_add", "bet_done", "bet_drop", "lesson"]);
});
