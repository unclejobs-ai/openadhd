---
name: keel-pretotype
description: Test demand cheaply before building, then time-box the build with a deadline and kill criteria. Use when someone is about to build something big and untested, asks "will people want this", needs a deadline, or must decide continue / narrow / pivot / stop. Not for choosing a tech stack (keel-architect).
---

# keel-pretotype — make sure it's the right it before building it right

Reply in the user's language. Agents make building cheap, which makes building the wrong thing cheap too. Fake it first, measure, then build.

## 1. Write the bet as a falsifiable hypothesis (XYZ)
"At least **X%** of **Y** will **Z**." Then shrink it to something you can test this week ("xyz"): "At least 10% of the 200 people who see my post in r/macapps will join the waitlist."
Set the **kill criteria before** running it: below what number do you stop or change?

## 2. Pick the cheapest pretotype that measures commitment
| Pretotype | What it is | Good for |
|---|---|---|
| Fake door | A button/page for a feature that doesn't exist yet; count clicks | features in an existing product |
| Landing + waitlist / preorder | One page, one promise, one call to action | new products |
| Explainer video | A 60-second demo of the promise, made with slides or a mockup | complex products |
| Concierge | Do the service by hand for a few people | services, AI workflows |
| Wizard of Oz | Looks automated, a human does it behind the scenes | AI features |
| Pinocchio | A non-working physical/visual model you "use" yourself for a week | habits, devices, daily tools |
| Infiltrator | Put your offer inside someone else's channel/store | marketplaces |
Measure skin in the game: emails, money, time booked — not likes.

## 3. Time-box everything
- Pretotype: **days**, not weeks.
- Each build bet: an appetite of 1–2 weeks (`keel bet add "…" --weeks 2`). When the due date passes, don't extend by default — **narrow** the bet or **drop** it (Shape Up's circuit breaker).
- Optional public deadline (a launch date posted somewhere) if the builder works better with outside pressure.

## 4. Decide out loud
`keel verdict continue|narrow|pivot|stop --why "<what the numbers showed>"`. Stopping is progress: it frees the builder for the next idea. Record what was learned.

## 5. Then build the thinnest real thing
A tracer bullet: one path from screen to storage that actually works end to end, shown as a demo (see keel-rhythm). Tick `pretotype`, `tracer` and `oneUser` gates with evidence.
