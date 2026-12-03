---
name: trace
description: Hold one thing and push a thin tracer bullet end to end — screen to storage — with pre-build sharpening, independent verification, weekly visible demos, a daily NOW, and adaptive rescue when stuck or tired. Use when starting to build, when there is no visible progress, when motivation drops, when stuck in a failure loop, or when asked "what do I do today". Step 4 of the open-adhd workflow (aim -> probe -> stack -> trace -> deliver).
license: MIT
compatibility: "Requires Node >= 20 and open-adhd CLI or open-adhd-mcp"
allowed-tools: "openadhd_state openadhd_act openadhd_codemode"
metadata:
  version: "0.5.0"
  stage: "prove"
  companion-agent: "agents/sharpener.md, agents/verifier.md"
---

# /open-adhd:trace — hold one thing, fire it all the way through

## 0. Load Live State & Patterns
Call `openadhd_state(includePatterns=true)` (fallback: `open-adhd status --json && open-adhd patterns --json`). Check active behavioral signals (`failure_loop`, `scope_drift`, `marathon_rot`, `unclosed_now`, `demo_drought`) before writing code. Read [references/sharpen-and-verify.md](references/sharpen-and-verify.md) when starting a non-trivial slice.

## 1. NOW — Hold Exactly One Thing
Start every session with one verifiable `NOW`: `open-adhd now "<one thing>"` (or `openadhd_act(action="now")`). Close it honestly: `open-adhd now done --output "<artifact>"` or `open-adhd now not`. Park detours via `open-adhd notnow "…"` or `/open-adhd:triage`.

## 2. Sharpen -> Thin Tracer -> Independent Verify
1. **Sharpen (the `open-adhd-sharpener` agent (`agents/sharpener.md`)):** Before coding a vague or multi-file task, classify it as **Experiment** (thin slice, zero polish) vs **Taste/Craft**, name the primary source, and lock an objective external oracle.
2. **Fire the thin tracer:** One input -> one real path -> saved -> shown. Only *good enough* to reach the demo.
3. **Independent Verify (the `open-adhd-verifier` agent (`agents/verifier.md`)):** Run a fresh read-only verifier to check diff-vs-bet scope, `open-adhd check --json`, and real test/command output. Never grade your own work.
4. **Demo 1–2 times a week:** Record something runnable and visible via `open-adhd demo "<what you showed>"`. Tick `tracer` and `oneUser` gates with evidence.

## 3. Working With Agents Safely
- Give small, verifiable tasks with an objective oracle; separate planning/sharpening from implementation and verification.
- **In-your-own-words:** never keep core agent code you cannot explain line by line.
- One heavy job per machine: wrap builds and full suites with `open-adhd heavy run -- <cmd>`.

## 4. Adaptive Rescue (Stuck, Tired, Failure Loop)
If `patterns.mode` is `recover`, `narrow`, or `verify` — or you feel stuck:
1. Name the pattern plainly without guilt.
2. Shrink `NOW` to a 30-minute visible slice; move everything else to `NOT NOW`.
3. Commit a clean checkpoint if dirty files >= 20.
4. If the premise itself is weak, run `/open-adhd:probe` verdict (`narrow` | `pivot` | `stop`).

## Always
- Reply in the user's language, plain words; one question at a time with a recommended default.
- Back claims with evidence (file, command, link, person); read official docs for the version in use; say "unknown" when unverified.
- Turn recurring agent mistakes into guards: `open-adhd lesson "<mistake>" --rule "<rule>"`.
