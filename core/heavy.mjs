// open-adhd core · one heavy job per machine: detection, lock, and the queueing `heavy run` wrapper.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { t } from "./i18n.mjs";
import { ts } from "./state.mjs";

export const HEAVY = [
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
function sleep(ms) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }
export function heavyRun(argv, waitSec = 3600) {
  const dir = heavyLockDir();
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const deadline = Date.now() + waitSec * 1000;
  let told = false;
  for (;;) {
    liveHeavy();
    try { fs.mkdirSync(dir); break; } catch {}
    if (Date.now() > deadline) { console.error(t("heavyTimeout")); return 75; }
    if (!told) { const l = liveHeavy(); console.error(t("heavyQueued", { owner: l ? `pid ${l.pid} ${l.cmd}` : "other job" })); told = true; }
    sleep(3000);
  }
  fs.writeFileSync(path.join(dir, "owner.json"), JSON.stringify({ pid: process.pid, start: procStart(process.pid), cmd: argv.join(" "), at: ts() }));
  try {
    execFileSync(argv[0], argv.slice(1), { stdio: "inherit" });
    return 0;
  } catch (e) {
    return typeof e.status === "number" ? e.status : 1;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
