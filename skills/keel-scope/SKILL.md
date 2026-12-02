---
name: keel-scope
description: Handle new ideas, scope creep and detours without losing them or the plot. Use when the user (or you) proposes a new feature mid-task, says "while we're at it", "also", "quick addition", wants a rewrite or a second platform, when work touches files outside active bets, or when a Keel hook warns about scope.
---

# keel-scope — drifting is normal, noticing is the skill

Reply in the user's language.

## The detour protocol (30 seconds)
1. **Stop** and name it: "This is outside the current bet (B2 checkout)."
2. **Park** it so it is not lost: `keel park "<idea, one line, why it came up>"`.
3. **Return** to the active bet and say what the next step is.
4. Only if it truly must change now → **keel-decide** (options, choice, why, how to undo), then `keel bet add` (finish or drop another bet if the budget is full).

## Bets
- A bet is a unit of work with a title and the paths it may touch: `keel bet add "Checkout v1" --paths "src/checkout/**,app/api/pay/**"`.
- Budget default 3 active bets. Full? Finish (`keel bet done B1`) or drop (`keel bet drop B1`) before starting another.
- Bets should be finishable in days, not months. Too big → split, keep only the first slice as the bet.

## Smells that mean "scope is leaking"
- A design system growing faster than the product (Crewboard: 26% of web code).
- Old and new implementations both alive (two UIs, half-migrated auth). Finish the migration or roll it back before new work.
- Many versions in one day, many branches, >50 uncommitted changes.
- Screens added before one flow works end to end.

## Say no kindly
Offer the smallest version that serves the north star, and park the rest. "Yes, later" beats "no".
