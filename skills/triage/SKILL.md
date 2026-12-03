---
name: triage
description: Decide what gets your attention — a 30-second NOW / NOT NOW / NEVER verdict when pulled toward a new tool, app, skill, idea, or link; bets and decision receipts; adaptive pattern recovery; and a weekly sweep. Use when pulled mid-task ("wait", "shiny", "should we try", "잠깐", "끌린다", "이거 해볼까"), sharing a new tool or link, choosing between options, or running the weekly review.
license: MIT
compatibility: "Requires Node >= 20 and open-adhd CLI or open-adhd-mcp"
allowed-tools: "openadhd_state openadhd_act openadhd_codemode"
metadata:
  version: "0.5.0"
  stage: "any"
  companion-agent: "agents/coach.md"
---

# /open-adhd:triage — now, not now, or never

## 0. Load Live State & Patterns
Call `openadhd_state(includePatterns=true)` (fallback: `open-adhd status --json && open-adhd patterns --json`). If `pull_storm` or `notnow_graveyard` is active, consult [references/pattern-playbook.md](references/pattern-playbook.md).

For a fast-thinking brain there are two times: **NOW** and **NOT NOW**. Make the call in 30 seconds so new pulls never silently hijack the active work.

## 1. Short Mode — 30 Seconds, No Research, No Sales Pitch
1. State the active `NOW` (`open-adhd now`). If none exists, name it first.
2. Ask the 5-step filter concisely; the builder answers:
   1. **Doubt** — who asked for this? Name a person (me, a customer, a user) + one piece of evidence. None -> stop.
   2. **Delete** — does something you already have cover it? What would doing this force you to pause?
   3. **Simplify** — what is the smallest possible version?
   4. **Speed** — does it finish today?
   5. **Automate** — only after doing it manually 3 times.
3. The **builder** (never the agent) records one verdict:
   `open-adhd triage "<thing>" --verdict now|notnow|never --why "<deciding step>"`
4. Return immediately to `NOW`. **Prefer NOT NOW in the heat of the moment** — strong pulls often fade by tomorrow.

## 2. Bets and Decision Receipts
- Keep at most 1 active bet (2 queued), each with `--paths` and a 1–2 week due date (`open-adhd bet add`). Overdue -> narrow or drop.
- Direction, stack, pricing, or gate-override calls: compare 2–3 options across cost, risk, and reversibility (recommendation first), then record `open-adhd decide "<question>" --options "A|B" --chose A --why "…" --undo "…"`.

## 3. Weekly Sweep (30 Minutes, Same Day Weekly)
Invoke the `open-adhd-coach` agent (`agents/coach.md`) (which aggregates `patterns`, `demos`, `triage`, `decisions`, `lessons`, and `notnow.md` in one `openadhd_codemode` call), then decide:
1. Shipped to users (not raw commits) · 2. Active bet verdict (`continue|narrow|pivot|stop`) · 3. `NOT NOW` prune (promote <=1, drop stale) · 4. Tools/repos opened this week (keep or remove) · 5. Recurring friction -> `open-adhd lesson` · 6. Next week's `NOW`.

## Always
- Reply in the user's language, plain words; one question at a time with a recommended default.
- Back claims with evidence (file, command, link, person); read official docs for the version in use; say "unknown" when unverified.
- Turn recurring agent mistakes into guards: `open-adhd lesson "<mistake>" --rule "<rule>"`.
