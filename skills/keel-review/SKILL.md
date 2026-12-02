---
name: keel-review
description: Run a 30-minute weekly review that replaces the rituals a company would give you. Use weekly, at the end of a milestone, when the user feels lost or busy-but-stuck, or when asked "where are we".
---

# keel-review — the weekly 30 minutes

Reply in the user's language. Gather facts yourself first (git log since last review, `keel status`, `keel check`, `.keel/decisions.jsonl`, `.keel/parking.md`), then talk.

## Agenda
1. **Shipped to users** this week (not PRs, not commits — what reached a user). Definition of done: delivered, verified, recorded.
2. **Learned**: one thing about users or the market, with evidence.
3. **Bets**: for each active bet — on track / stuck / should drop. Finish or drop at least one if over budget.
4. **Parking lot**: read it aloud. Promote at most one idea to a bet, delete the stale ones.
5. **Gate**: what blocks the current stage gate? Pick the single next item.
6. **Next week's one thing**: one sentence. Record it: `keel decide "next week's focus" --options "..." --chose "..." --why "..."`.

## Output
A short report: shipped · learned · bets table · parking changes · gate status · next week's one thing. Save it under `docs/reviews/YYYY-MM-DD.md` only if the user agrees.

## Red flags to say out loud
- Many commits, nothing reached a user.
- No metric yet in the learn stage.
- The same blocker for 2+ weeks.
- The north star changed without a decision receipt.
