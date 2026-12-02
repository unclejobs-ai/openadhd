---
name: probe
description: Test demand cheaply before building, set a deadline and kill criteria, then decide continue / narrow / pivot / stop. Use when about to build something big and untested, when asked "will people want this", when a deadline is needed, or when a bet is overdue. Step 2 of the openadhd workflow (aim → probe → stack → trace → deliver).
---

# /openadhd:probe — make sure it's the right thing before building it right

## Where we are
!`openadhd status 2>/dev/null || echo "openadhd: no state in this repo yet (run openadhd init)"`

(If the line above shows a literal command instead of a status, run `openadhd status` yourself.)

Agents make building cheap, which makes building the wrong thing cheap too. Fake it first, measure, then build.

## 1. A falsifiable bet (XYZ)
"At least **X%** of **Y** will **Z**." Shrink it to this week: "At least 10% of the ~200 people who see my post in r/macapps join the waitlist." Write the **kill criteria before** running it.

## 2. The cheapest pretotype that measures commitment
| Pretotype | Good for |
|---|---|
| Fake door — a button for a feature that doesn't exist; count clicks | features in an existing product |
| Landing + waitlist / preorder | new products |
| 60-second explainer video of the promise | complex products |
| Concierge — do it by hand for a few people | services, AI workflows |
| Wizard of Oz — looks automated, a human does it | AI features |
| Fake script — a CLI that only prints what it *would* do; use it for a day (Mitchell Hashimoto started Vagrant and Terraform this way) | developer tools |
Measure skin in the game: emails, money, time booked — not likes.

## 3. Time-box
Pretotype: days. Each build bet: 1–2 weeks (`openadhd bet add "…" --weeks 2`). Past due → narrow or drop, don't extend.

## 4. Decide out loud
`openadhd verdict continue|narrow|pivot|stop --why "<what the numbers showed>"`. Stopping is progress. Then tick `openadhd gate tick pretotype --evidence "…"`.

## 5. Start the slow outside things now
Apple Developer ID / notarization, payment account and tax approval, store reviews: apply during this stage so they're ready later. `openadhd gate tick externalWaits --evidence "…"`.

## Always
- Reply in the user's language, in plain words; one question at a time with a recommended default.
- Back claims with evidence (file, command, link, person); read the official docs for the version in use; say "unknown" when unverified.
- When an agent mistake could recur, make a guard: `openadhd lesson "<mistake>" --rule "<rule>"` (harness engineering).
