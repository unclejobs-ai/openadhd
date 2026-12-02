#!/usr/bin/env node
// openadhd installer. Default is a dry run that prints the plan; nothing changes until --apply.
// Usage: node install.mjs [--apply] [--only cli,claude,codex,opencode,pi] [--uninstall]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const HOME = os.homedir();
const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const UNINSTALL = args.includes("--uninstall");
const onlyArg = args[args.indexOf("--only") + 1];
const ONLY = args.includes("--only") && onlyArg ? new Set(onlyArg.split(",")) : null;
const want = (t) => !ONLY || ONLY.has(t);
const SKILLS = fs.readdirSync(path.join(ROOT, "skills")).filter((d) => fs.existsSync(path.join(ROOT, "skills", d, "SKILL.md")));
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const plan = [];

function link(target, at, label) {
  plan.push({ label, run() {
    if (UNINSTALL) { if (fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink()) fs.unlinkSync(at); return; }
    fs.mkdirSync(path.dirname(at), { recursive: true });
    const st = fs.lstatSync(at, { throwIfNoEntry: false });
    if (st && !st.isSymbolicLink()) throw new Error(`${at} exists and is not a symlink — left untouched`);
    if (st) fs.unlinkSync(at);
    fs.symlinkSync(target, at);
  }, show: `${UNINSTALL ? "remove link" : "link"} ${at} -> ${target}` });
}
function skillsInto(dir, label) {
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  for (const s of SKILLS) link(path.join(ROOT, "skills", s), path.join(dir, s), label);
}
function mergeCodexHooks() {
  const file = path.join(HOME, ".codex", "hooks.json");
  if (!fs.existsSync(path.join(HOME, ".codex"))) return;
  const ours = JSON.parse(fs.readFileSync(path.join(ROOT, "adapters", "codex", "hooks.json"), "utf8").replaceAll("__KEEL_ROOT__", ROOT));
  plan.push({ label: "codex", show: `${UNINSTALL ? "remove openadhd entries from" : "merge openadhd hooks into"} ${file} (backup ${file}.bak-openadhd-${stamp})`, run() {
    const cur = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { hooks: {} };
    if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.bak-openadhd-${stamp}`);
    cur.hooks = cur.hooks || {};
    for (const ev of Object.keys(cur.hooks)) cur.hooks[ev] = cur.hooks[ev].filter((g) => !JSON.stringify(g).includes("/core/openadhd.mjs"));
    if (!UNINSTALL) for (const [ev, groups] of Object.entries(ours.hooks)) cur.hooks[ev] = [...(cur.hooks[ev] || []), ...groups];
    fs.writeFileSync(file, JSON.stringify(cur, null, 2) + "\n");
  } });
}

if (want("cli")) link(path.join(ROOT, "core", "openadhd.mjs"), path.join(HOME, ".local", "bin", "openadhd"), "cli");
// Codex, OpenCode, Pi and omp all read ~/.agents/skills, so skills are linked once there.
if (want("codex") || want("opencode") || want("pi")) skillsInto(path.join(HOME, ".agents", "skills"), "skills");
if (want("codex")) mergeCodexHooks();
if (want("opencode") && fs.existsSync(path.join(HOME, ".config", "opencode"))) {
  link(path.join(ROOT, "adapters", "opencode", "openadhd.js"), path.join(HOME, ".config", "opencode", "plugins", "openadhd.js"), "opencode");
}
if (want("pi")) {
  for (const base of [path.join(HOME, ".omp", "agent"), path.join(HOME, ".pi", "agent")]) {
    if (!fs.existsSync(base)) continue;
    link(path.join(ROOT, "adapters", "pi", "openadhd.ts"), path.join(base, "extensions", "openadhd.ts"), "pi");
  }
}

console.log(`openadhd installer — ${APPLY ? (UNINSTALL ? "UNINSTALL" : "APPLY") : "DRY RUN (nothing changes; add --apply)"}\nsource: ${ROOT}\n`);
for (const p of plan) console.log(`  [${p.label}] ${p.show}`);
if (want("claude")) {
  console.log(`\n  [claude] Claude Code installs plugins itself. In Claude Code run:\n           /plugin marketplace add ${ROOT}\n           /plugin install openadhd@openadhd`);
}
if (want("codex")) console.log("  [codex] Codex asks you to trust new hooks on first run — review and accept them there.");
if (!APPLY) process.exit(0);
let failed = 0;
for (const p of plan) { try { p.run(); } catch (e) { failed++; console.error(`  ✗ ${p.show}: ${e.message}`); } }
fs.chmodSync(path.join(ROOT, "core", "openadhd.mjs"), 0o755);
console.log(failed ? `\nDone with ${failed} problem(s).` : "\nDone.");