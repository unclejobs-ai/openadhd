import "./fixture-env.test.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as k from "./openadhd.mjs";
import { runCodeMode, handleRequest } from "./openadhd-mcp.mjs";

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

test("MCP stdio handshake: initialize, tools/list (exact 3 tools), resources/list (4 resources)", async () => {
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
    ["openadhd_state", "openadhd_act", "openadhd_codemode"],
  );
  assert.equal(res[2].result.resources.length, 4);
  assert.match(res[3].result.contents[0].text, /mcp-demo/);
});

test("MCP tools/call: openadhd_act + openadhd_state + openadhd_codemode end-to-end", async () => {
  const d = repo();
  const res = await sendRpc(d, [
    { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "openadhd_act", arguments: { cwd: d, action: "now", params: { thing: "Ship MCP server" } } } },
    { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "openadhd_act", arguments: { cwd: d, action: "bet_add", params: { title: "MCP", paths: ["core/**"], weeks: 2 } } } },
    { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "openadhd_act", arguments: { cwd: d, action: "triage", params: { what: "shiny-tool", verdict: "notnow", why: "stay focused" } } } },
    { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "openadhd_state", arguments: { cwd: d, includePatterns: true, lang: "en" } } },
    {
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: {
        name: "openadhd_codemode",
        arguments: {
          cwd: d,
          code: `
            const st = adhd.state();
            const bet = st.bets.find(b => b.status === "active");
            const checkScope = adhd.matchPaths(["core/openadhd-mcp.mjs", "skills/focus/SKILL.md"], bet.paths);
            return { betId: bet.id, parked: adhd.notnow().length, triageCount: adhd.logs("triage", 10).length, checkScope };
          `,
        },
      },
    },
  ]);

  const actNow = JSON.parse(res[0].result.content[0].text);
  assert.equal(actNow.ok, true);
  assert.equal(actNow.result.now, "Ship MCP server");

  const stateSnap = JSON.parse(res[3].result.content[0].text);
  assert.equal(stateSnap.now, "Ship MCP server");
  assert.equal(stateSnap.activeBet.id, "B1");
  assert.ok(stateSnap.patterns);

  const cm = JSON.parse(res[4].result.content[0].text);
  assert.equal(cm.ok, true);
  assert.equal(cm.result.betId, "B1");
  assert.equal(cm.result.parked, 1);
  assert.equal(cm.result.triageCount, 1);
  assert.deepEqual(cm.result.checkScope.inside, ["core/openadhd-mcp.mjs"]);
  assert.deepEqual(cm.result.checkScope.outside, ["skills/focus/SKILL.md"]);
});

test("openadhd_codemode sandbox blocks host escapes, infinite loops, and oversized output", () => {
  const d = repo();
  // 1. No process / require / fs access
  assert.throws(() => runCodeMode({ cwd: d, code: "return process.exit(1);" }), /process is not defined/);
  assert.throws(() => runCodeMode({ cwd: d, code: "return require('node:fs');" }), /require is not defined/);

  // 2. Constructor escape via guest or adhd function must fail (codeGeneration.strings=false + zero host refs)
  assert.throws(
    () => runCodeMode({ cwd: d, code: "return adhd.state.constructor.constructor('return process')();" }),
    /Code generation from strings disallowed|process is not defined/,
  );
  assert.throws(
    () => runCodeMode({ cwd: d, code: "return globalThis.constructor.constructor('return process')();" }),
    /Code generation from strings disallowed|process is not defined/,
  );

  // 3. Infinite loop terminates within timeout
  assert.throws(
    () => runCodeMode({ cwd: d, code: "while (true) {}", timeoutMs: 120 }),
    /timed out/i,
  );

  // 4. Dynamic import(), Promise.reject, and async throws cannot escape or crash the server
  assert.throws(
    () => runCodeMode({ cwd: d, code: 'return import("node:fs");' }),
    /dynamic import\(\) is not allowed/,
  );
  assert.throws(
    () => runCodeMode({ cwd: d, code: 'return Promise.reject(new Error("boom"));' }),
    /Promise is not defined/,
  );
  assert.throws(
    () => runCodeMode({ cwd: d, code: 'return (async () => { throw new Error("boom"); })();' }),
    /Promise returns are not supported/,
  );

  // 5. Oversized quote-heavy JSON payload is strictly capped <= 8192 bytes UTF-8
  const big = runCodeMode({ cwd: d, code: 'return Array.from({ length: 500 }, (_, i) => ({ id: i, msg: "quote \\"한글\\" test" }));' });
  assert.equal(big.truncated, true);
  assert.equal(big.result.truncated, true);
  assert.ok(Buffer.byteLength(JSON.stringify(big.result), "utf8") <= 8192, "final serialized payload must stay <= 8192 bytes");
});

test("MCP stdio survives hostile codemode dynamic import and invalid JSON-RPC request", async () => {
  const d = repo();
  const res = await sendRpc(d, [
    123,
    { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "openadhd_codemode", arguments: { cwd: d, code: 'return import("node:fs");' } } },
    { jsonrpc: "2.0", id: 2, method: "ping", params: {} },
  ]);
  assert.equal(res[0].error.code, -32600);
  assert.equal(res[1].result.isError, true);
  assert.deepEqual(res[2].result, {}, "server must stay alive after blocked dynamic import");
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
