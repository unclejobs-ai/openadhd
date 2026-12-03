---
name: aim
description: Aim before building — set the target person, their pain, the promise, non-goals, the first sales channel, and the customer journey. Use when someone says "I want to build X", has no north star, when README / PRD / landing describe different users or prices, or asks how to sell or reach users. Step 1 of the open-adhd workflow (aim -> probe -> stack -> trace -> deliver).
license: MIT
compatibility: "Requires Node >= 20 and open-adhd CLI or open-adhd-mcp"
allowed-tools: "openadhd_state openadhd_act openadhd_codemode"
metadata:
  version: "0.5.0"
  stage: "frame"
  companion-agent: "agents/sharpener.md"
---

# /open-adhd:aim — who, what pain, what promise, and how they will find you

## 0. Load Live State
Call `openadhd_state` (fallback: `open-adhd status --json`). If uninitialized, run `openadhd_act(action="init")` or `open-adhd init`. If the user's idea is broad or ambiguous, invoke the `open-adhd-sharpener` agent (`agents/sharpener.md`) first to reframe before setting the north star.

Interview one question at a time with concrete options, recommendation first. Help the builder make a sharp falsifiable guess, then validate it in `/open-adhd:probe`.

## 1. The Person — Narrowest Group That Would Pay First
Who exactly (a person you could name, not a market) · when the pain hits · what they use today instead (try it yourself) · what it costs them in time or money.

## 2. Promise and Limits
North star in one sentence: *For WHO who PAIN, PRODUCT PROMISE* — no "and". Record at least 3 tempting non-goals via `openadhd_act(action="set")` or CLI:
```sh
open-adhd set who "…" && open-adhd set pain "…" && open-adhd set promise "…"
open-adhd set north "For … who …, … ."
open-adhd set nongoal "…"   # >= 3
```

## 3. Channel — Decide Before Building
Bullseye: brainstorm channels, test 3 cheaply, focus on 1 (communities where the person already hangs out, content/SEO, direct outreach, marketplaces, integrations, existing audience). Record with `open-adhd set channel "…"`.

## 4. Customer Journey (One Line per Step)
| Step | Question |
|---|---|
| Find | Where do they first hear of it? |
| Try | What must happen in the first 5 minutes (the "aha")? |
| Keep | Why come back next week? |
| Pay | For what, when, how much? |
| Tell | Why tell a friend? |

The weakest step is usually the real product risk.

## 5. Check Repo Agreement & Gate Evidence
- If README, PRD, landing copy, or pricing in code disagree, list exact contradictions (`file · claim`) and ask which is true.
- Commitment beats compliments: waitlist signup, preorder, booked call, or intro to a peer. Tick only real evidence: `open-adhd gate tick commitment --evidence "…"`, `alternatives`, `channel`.

## Always
- Reply in the user's language, plain words; one question at a time with a recommended default.
- Back claims with evidence (file, command, link, person); read official docs for the version in use; say "unknown" when unverified.
- Turn recurring agent mistakes into guards: `open-adhd lesson "<mistake>" --rule "<rule>"`.
