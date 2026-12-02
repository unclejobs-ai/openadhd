---
name: probe
description: Test demand cheaply before building, set a deadline and kill criteria, then decide continue / narrow / pivot / stop. Use when about to build something big and untested, when asked "will people want this", when a deadline is needed, or when a bet is overdue. Step 2 of the openadhd workflow (aim -> probe -> stack -> trace -> deliver).
license: MIT
compatibility: "Requires Node >= 20 and openadhd CLI or openadhd-mcp"
allowed-tools: "openadhd_state openadhd_act openadhd_codemode"
metadata:
  version: "0.5.0"
  stage: "frame"
  companion-agent: "agents/sharpener.md"
---

# /openadhd:probe — make sure it is the right thing before building it right

## 0. Load Live State
Call `openadhd_state` (fallback: `openadhd status --json`). Agents make building cheap, which also makes building the wrong thing cheap. Fake it first, measure commitment, then build.

## 1. A Falsifiable Bet (XYZ)
"At least **X%** of **Y** will **Z**." Shrink it to this week (e.g., "At least 10% of ~200 readers of my post join the waitlist"). Write the **kill criteria before** running the test. Use `agents/sharpener.md` to confirm this is an **Experiment** (reversible, zero polish), not Craft.

## 2. Cheapest Pretotype That Measures Commitment
| Pretotype | Best For |
|---|---|
| Fake door — button for an unbuilt feature; count clicks | Features inside an existing product |
| Landing page + waitlist or preorder | New products |
| 60-second explainer video of the promise | Complex workflows |
| Concierge — deliver manually for 3–5 users | Services, AI workflows |
| Wizard of Oz — looks automated, human runs the backend | AI features |
| Fake script — CLI that prints what it *would* do; use it for a day | Developer tools |

Measure skin in the game: emails, money, or booked time — never likes.

## 3. Time-Box & Verdict
- Pretotype: days. Build bets: 1–2 weeks (`openadhd bet add "…" --paths "src/…" --weeks 2`). Past due -> narrow or drop, never silently extend.
- Decide out loud with numbers: `openadhd verdict continue|narrow|pivot|stop --why "<what the numbers showed>"`. Stopping is progress.
- Tick evidence: `openadhd gate tick pretotype --evidence "…"`.

## 4. Start Slow External Waits Early
Code signing / notarization, payment/tax approval, and store reviews have external queues. Start them now and record `openadhd gate tick externalWaits --evidence "…"`.

## Always
- Reply in the user's language, plain words; one question at a time with a recommended default.
- Back claims with evidence (file, command, link, person); read official docs for the version in use; say "unknown" when unverified.
- Turn recurring agent mistakes into guards: `openadhd lesson "<mistake>" --rule "<rule>"`.
