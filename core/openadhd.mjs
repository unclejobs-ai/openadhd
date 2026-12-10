#!/usr/bin/env node
// open-adhd core (Aim · Decide · Hold · Deliver): zero-dependency ESM core shared by CLI, MCP, and every agent adapter.
// Fail-open by design: an internal error never stops the agent.
// This file is the entry point (CLI bin, hook command, public API). The logic lives in the modules re-exported below.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { main } from "./cli.mjs";

export { analyzePatterns, normalizeCommandSig } from "./patterns.mjs";
export { resolveLang, stageLabel, verdictLabel } from "./i18n.mjs";
export * from "./state.mjs";
export * from "./work.mjs";
export * from "./thread.mjs";
export * from "./parked.mjs";
export * from "./week.mjs";
export * from "./check.mjs";
export * from "./compass.mjs";
export * from "./commands.mjs";
export * from "./scope.mjs";
export * from "./heavy.mjs";
export * from "./policy.mjs";
export * from "./hooks.mjs";
export * from "./cli.mjs";

const isMain = (() => {
  try { return !!process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
})();
if (isMain) Promise.resolve(main()).then(
  (code) => { process.exitCode = code; },
  (error) => { console.error(error.message); process.exitCode = 1; },
);
