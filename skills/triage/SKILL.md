---
name: triage
description: Decide what gets your attention — a 30-second NOW / NOT NOW / NEVER verdict when pulled toward a new tool, app, skill, idea or link; bets and decision receipts; and a weekly sweep of everything opened. Use when the builder says "잠깐", "끌린다", "이거 해볼까", "should we try", shares a new tool or link mid-task, wants to start something new, must choose between options, or at the weekly review. Forked from the owner's gyeokmul (성의 · 정심 · 수신).
---

# /openadhd:triage — now, not now, or never

## Where we are
!`openadhd status 2>/dev/null || echo "openadhd: no state in this repo yet (run openadhd init)"`

(If the line above shows a literal command instead of a status, run `openadhd status` yourself.)

For an ADHD brain there are two times: **now** and **not now**. This skill makes that call fast and honest, so new things don't steal the NOW. If the user has a gyeokmul home (`$OPENADHD_LEARN_HOME` or `~/project/gyeokmul`), keep its records in sync instead of starting a second record.

## 1. Short mode — 30 seconds, no research, no recommendation
1. Name the NOW (`openadhd now`). If there is none, ask for it first.
2. Five steps, one question each; the builder answers:
   1. **Doubt** — who wanted this? A name (me · a customer · a viewer) and one piece of evidence. None → stop.
   2. **Delete** — does something existing already do it? What would doing this make you stop?
   3. **Simplify** — the smallest version.
   4. **Speed** — does it finish today?
   5. **Automate** — only after doing it by hand three times.
3. The builder (not you) gives one verdict:
   `openadhd triage "<thing>" --verdict now|notnow|never --why "<the step that decided it>"`
   NOW replaces the current NOW (rare). NOT NOW goes on the list. NEVER is recorded and dropped.
4. Back to the NOW.
**Prefer NOT NOW in the moment.** If the pull is strong, NOT NOW today and re-judge tomorrow — verdicts flip easily while the pull is fresh.

## 2. Bets and decisions
- One active build bet, two queued, each with paths and a due date: `openadhd bet add "…" --paths "src/x/**" --weeks 2`. Past due → narrow or drop. `openadhd bet done B1` starts the next.
- Choices that change direction, stack, price, target user or a gate: 2–3 options with the same fields (cost, risk, reversibility), recommendation first, then `openadhd decide "…" --options "A|B" --chose A --why "…" --undo "…"`. If research can settle it, decide and record; escalate only taste, money, legal or irreversible calls.

## 3. Weekly sweep (30 minutes, same weekday every week)
Gather facts first (git log since last week, `openadhd status`, `openadhd check`, `.openadhd/notnow.md`, decisions, demos, newly installed apps/skills), then:
1. **Shipped to users** (not commits). 2. **Learned** one thing, with evidence. 3. **Bets**: finish, narrow or drop. 4. **NOT NOW list**: promote at most one, NEVER the stale ones. 5. **Opened this week** (repos, apps, skills, hooks): keep or remove each. 6. **Lessons**: agent mistakes → `openadhd lesson`. 7. **Next week's NOW**.

## Always
- Reply in the user's language, in plain words; one question at a time with a recommended default.
- Back claims with evidence (file, command, link, person); read the official docs for the version in use; say "unknown" when unverified.
- When an agent mistake could recur, make a guard: `openadhd lesson "<mistake>" --rule "<rule>"` (harness engineering).
