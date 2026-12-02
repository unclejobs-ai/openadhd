---
name: keel-scope
description: Handle new ideas, scope creep, detours and direction changes without losing them — park ideas, manage bets with due dates, record decisions as receipts. Use when a new feature comes up mid-task ("while we're at it", "also", "quick addition"), a rewrite or second platform is proposed, a bet is overdue, a Keel scope warning fires, or options must be chosen. Not for testing demand (keel-pretotype).
---

# keel-scope — drifting is normal, noticing is the skill

Reply in the user's language.

## Detour protocol (30 seconds)
1. **Name it:** "This is outside the current bet (B2 checkout)."
2. **Park it:** `keel park "<idea, one line, why it came up>"`.
3. **Return:** say the next step on the active bet.
4. Must it change now? Make a decision (below), then `keel bet add`.

## Bets
- One active build bet at a time, up to two waiting: `keel bet add "Checkout v1" --paths "src/checkout/**" --weeks 2`.
- Each bet has a due date. When it passes: **narrow** (cut to the part that matters) or **drop** — don't extend by default.
- `keel bet done B1` starts the next queued bet automatically.
- Smells: a design system growing faster than the product; old and new implementations both alive; many versions in a day; >50 uncommitted changes; screens added before one flow works end to end.

## Decisions leave receipts
1. One-line question. 2. Two or three real options with the same fields (cost, risk, reversibility, what it unlocks), recommendation first. 3. If research or measurement can settle it, decide and record; escalate only taste, money, legal or irreversible choices. 4. Record:
```
keel decide "<question>" --options "A|B|C" --chose B --why "<evidence>" --undo "<how to reverse>"
```
Changing the target user can be learning, not drift — that's `keel verdict pivot --why "…"`, which sends the project back to framing on purpose.

## Say no kindly
Offer the smallest version that serves the north star and park the rest. "Yes, later" beats "no".
