---
name: keel-decide
description: Make and record decisions as receipts so they survive session resets. Use when choosing between options (stack, pricing, scope, target user), changing direction, forcing past a stage gate, dropping a bet, or whenever the user says "let's go with" / "decide" / "which one".
---

# keel-decide — decisions leave receipts

Reply in the user's language.

1. **Frame the question** in one line.
2. **Options**: 2–3 real options shown with the same fields (cost, risk, reversibility, what it unlocks). Put your recommendation first and say why.
3. **Decide who decides**: if research, comparison or measurement can settle it, decide yourself and record it (owner canon A14). Escalate only taste, money, legal, or irreversible choices.
4. **Record**:
```
keel decide "<question>" --options "A|B|C" --chose B --why "<evidence-based reason>" --undo "<how to reverse>"
```
5. If the decision changes the north star, non-goals, bets or stage, update them right after (`keel set …`, `keel bet …`).

## Rules
- No receipt, no decision. Verbal agreements get lost when the session ends.
- Every receipt needs a way to undo, or an explicit "irreversible — confirmed by <who>".
- Forcing past a gate (`keel stage next --force --why`) writes a receipt automatically; mention it to the user.
