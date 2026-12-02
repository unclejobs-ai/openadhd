---
name: keel-rhythm
description: Keep going without burning out — demo-driven progress, daily and weekly rhythm, end-of-day agents, deadlines, rescue when stuck or tired, and turning mistakes into guards. Use when the builder lost motivation, feels busy but stuck, has no visible progress, is tired, asks "where are we", or at the end of a week. Not for pulls toward new things (keel-gyeokmul).
---

# keel-rhythm — always have a next demo

Reply in the user's language. Based on Mitchell Hashimoto's practice: people finish projects when they keep *seeing* results.

## Demo-driven progress
- Aim for **1–2 demos a week**: something you can run and look at, even if ugly or throwaway (an ASCII preview, a CLI, a test counter going 1 → 4 → 13 passing).
- Pick the next task by "what gets me to a demo soonest". Make each part *good enough* to move on; don't let perfection or known future improvements block the demo.
- **Build for yourself first** and use it daily as early as possible; the missing pieces you hit become the next tasks.
- Record each demo: `keel demo "<what I showed>"`. Keel reminds you after 7 days without one.

## Daily
- Start: one thing to finish today — `keel today "…"`; end: `keel today done --output "…"` or `keel today not`.
- Hand the agent well-defined, verifiable tasks while you do the thinking work; turn off agent notifications and check in at natural breaks.
- Last 30 minutes: start agents on research, exploring vague ideas, or triage, so tomorrow starts warm.

## Weekly (30 minutes)
Gather facts first (git log since last week, `keel status`, `keel check`, decisions, parking lot, demos), then:
1. **Shipped to users** (not commits). Done = delivered, verified, recorded.
2. **Learned** one thing about users, with evidence.
3. **Bets:** on track / stuck / overdue → finish, narrow or drop.
4. **Parking lot:** promote at most one, delete stale ones.
5. **Gate:** the single next item.
6. **Lessons:** agent mistakes this week → `keel lesson … --rule …` (harness engineering).
7. **Next week's one thing**, recorded with `keel decide`.

## Rescue mode (stuck, tired, lost)
Signals: same blocker 2+ weeks, many commits but nothing reached a user, no demo in 2 weeks, the builder says they're tired or wants to quit.
1. Acknowledge it plainly; it's normal.
2. Shrink: what's a demo you could show by tomorrow? Cut everything else into the parking lot.
3. Offer to take the boring parts (agent), keep the parts the builder enjoys.
4. If the idea itself is the problem: `keel verdict narrow|pivot|stop`. Stopping is a valid, respectable outcome.
