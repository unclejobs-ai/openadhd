---
name: aim
description: Aim before building — set the target person, their pain, the promise, non-goals, the first sales channel and the customer journey. Use when someone says "I want to build X", has no north star, when README / PRD / landing describe different users or prices, or asks how to sell or reach users. Step 1 of the openadhd workflow (aim → probe → stack → trace → deliver).
---

# /openadhd:aim — who, what pain, what promise, and how they will find you

## Where we are
!`openadhd status 2>/dev/null || echo "openadhd: no state in this repo yet (run openadhd init)"`

(If the line above shows a literal command instead of a status, run `openadhd status` yourself.)

Interview one question at a time with concrete options, recommendation first. Beginners rarely know these answers; help them guess well, then plan how to check the guess (that's /openadhd:probe).

## 1. The person — the narrowest group that would pay first
Who exactly (a person you could name, not a market) · when the pain hits · what they do today instead (have the builder actually try it) · what it costs them.

## 2. Promise and limits
North star in one sentence: *For WHO who PAIN, PRODUCT PROMISE* — no "and". At least 3 non-goals, especially tempting ones.
```
openadhd set who "…"; openadhd set pain "…"; openadhd set promise "…"
openadhd set north "For … who …, … ."
openadhd set nongoal "…"   # ≥ 3
```

## 3. Channel — decide before building
Bullseye (from *Traction*): brainstorm many channels, test 3 cheaply, focus on 1. Common for solo builders: communities where the person already is, content/SEO, direct outreach, marketplaces/app stores, integrations, launch sites, an existing audience. `openadhd set channel "…"`.

## 4. Customer journey (one line per step)
| Step | Question |
|---|---|
| Find | Where do they first hear of it? |
| Try | What must happen in the first 5 minutes (the "aha")? |
| Keep | Why come back next week? |
| Pay | For what, when, how much? |
| Tell | Why tell a friend? |
The weakest step is usually the real product risk.

## 5. Check the repo agrees
If README, PRODUCT/PRD, landing copy or prices in code disagree, list contradictions (file · what it says) and ask which is true.

## 6. Evidence that counts (gate)
Commitment, not compliments (The Mom Test): an email on a waitlist, a preorder, a booked follow-up, an intro to a colleague. Tick only real evidence: `openadhd gate tick commitment --evidence "…"`, `alternatives`, `channel`.

## Always
- Reply in the user's language, in plain words; one question at a time with a recommended default.
- Back claims with evidence (file, command, link, person); read the official docs for the version in use; say "unknown" when unverified.
- When an agent mistake could recur, make a guard: `openadhd lesson "<mistake>" --rule "<rule>"` (harness engineering).
