---
name: trace
description: Hold one thing and push a thin tracer bullet through end to end — screen to storage — with a visible demo every week, a daily NOW, end-of-day agents, and rescue when stuck or tired. Use when starting to build, when there is no visible progress, when motivation drops, when the builder is busy but stuck, or asks "what do I do today". Step 4 of the openadhd workflow (aim → probe → stack → trace → deliver).
---

# /openadhd:trace — hold one thing, fire it all the way through

## Where we are
!`openadhd status 2>/dev/null || echo "openadhd: no state in this repo yet (run openadhd init)"`

(If the line above shows a literal command instead of a status, run `openadhd status` yourself.)

A tracer bullet goes the whole distance so you can see where it lands and correct the aim. Build the thinnest path that really works end to end, show it, adjust. People finish projects when they keep *seeing* results (Mitchell Hashimoto).

## NOW — the one thing
Start every session with one thing: `openadhd now "<one thing>"`. Close it honestly: `openadhd now done --output "<what came out: a demo, three sentences, a decision>"` or `openadhd now not`. Anything else that comes up is NOT NOW (`openadhd notnow "…"`) — or run /openadhd:triage if it pulls hard.

## The tracer
1. Pick the core flow from /openadhd:aim and cut it to one path: one input, one result, saved, shown.
2. Each part only *good enough* to reach the demo; don't let perfection or known future work block it.
3. **Demo 1–2 times a week** — something you can run and look at, even ugly (an ASCII preview, a CLI, a test counter 1 → 4 → 13). `openadhd demo "<what I showed>"`.
4. **Use it yourself** as early as possible; what breaks becomes the next task.
5. Tick `openadhd gate tick tracer --evidence "…"`, then `oneUser` when someone else has used it.

## Working with agents
- Give the agent small, verifiable tasks with a way to check itself (test, screenshot script); plan and execute in separate sessions.
- **Understand or revert:** never keep agent code you can't explain line by line.
- Turn off agent notifications; you decide when to check in.
- Last 30 minutes of the day: start agents on research, exploring a vague idea, or triage, so tomorrow starts warm.
- One heavy job per machine: wrap builds and full suites in `openadhd heavy run -- <cmd>` (it queues).

## Rescue (stuck, tired, lost)
Signals: same blocker 2+ weeks, many commits but nothing reached a user, no demo in 2 weeks, "I'm tired".
1. Say it plainly; it's normal. 2. Shrink to a demo you could show tomorrow; everything else → NOT NOW. 3. Offer to take the boring parts; keep the parts the builder enjoys. 4. If the idea is the problem: /openadhd:probe verdict. Stopping is respectable.

## Always
- Reply in the user's language, in plain words; one question at a time with a recommended default.
- Back claims with evidence (file, command, link, person); read the official docs for the version in use; say "unknown" when unverified.
- When an agent mistake could recur, make a guard: `openadhd lesson "<mistake>" --rule "<rule>"` (harness engineering).
