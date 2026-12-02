---
name: keel-frame
description: Set the target customer, their pain, the promise, non-goals, the sales channel and the customer journey before building. Use when someone says "I want to build X", when there is no north star, when README / PRD / landing describe different users or prices, or when asked how to sell or reach users. Not for technical design (use keel-architect) or testing demand (use keel-pretotype).
---

# keel-frame — who, what pain, what promise, and how they will find you

Reply in the user's language. Interview, one question at a time, with concrete options and your recommendation first. Write answers down as you go. Beginners rarely know these answers; help them guess well, then plan how to check the guess.

## 1. The person (narrowest group that would pay first)
- **Who** exactly — a person you could name ("solo Mac devs running 3+ coding agents"), not a market.
- **When** does the pain hit? What triggers it?
- **What do they do today** instead? (Often a spreadsheet, a habit, a competitor, or nothing.) Have the builder actually try that alternative.
- **What does it cost them?** Time, money, risk, anxiety.

## 2. The promise and the limits
- North star in one sentence: *For WHO who PAIN, PRODUCT PROMISE.* No "and" (that's two products).
- At least 3 non-goals, especially tempting ones.
```
keel set who "…"; keel set pain "…"; keel set promise "…"
keel set north "For … who …, … ."
keel set nongoal "…"   # ≥3
```

## 3. How they will find it (channel) — decide before building
Pick 1 primary channel to test first (Bullseye method from *Traction*: brainstorm many, rank, test 3 cheaply, focus on 1). Common for solo builders: communities where the person already hangs out (subreddits, Discord, X, Threads), content/SEO, direct outreach, marketplaces/app stores, integrations/platform directories, launch sites, existing audience. Record it: `keel set channel "…"`.

## 4. The customer journey (one line per step)
Use AARRR as the skeleton and write what happens at each step for *this* person:
| Step | Question | Example |
|---|---|---|
| Find | Where do they first hear of it? | a Threads post |
| Try | What's the first 5 minutes? What "aha" must happen? | paste a URL, see the result |
| Keep | Why come back next week? | weekly report |
| Pay | What do they pay for, when, how much? | after 3 free uses |
| Tell | Why would they tell a friend? | shareable result |
Find the weakest step; that's often the real product risk.

## 5. Check against the repo
If README, PRODUCT/PRD, landing copy or prices in code disagree, list contradictions in a table (file · what it says) and ask which is true. Propose doc edits only with approval.

## 6. Evidence that counts (gate 0)
Count **commitment**, not compliments (The Mom Test): a waitlist signup with an email, a preorder, a scheduled follow-up call, an intro to a colleague. Tick only real evidence: `keel gate tick commitment --evidence "…"`, `alternatives`, `channel`.

## Anti-patterns
"Everyone who…", picking the user because of what's already built, counting friendly chats as validation, no channel until after launch.
