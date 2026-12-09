# Aim — who, what pain, what promise, how they will find you

Interview one question at a time with concrete options, recommended first. The aim is a sharp guess that can be proven wrong, which `probe.md` then tests. If the idea is broad, narrow it first: restate what is being removed for whom, in one line.

## The person
The narrowest group that would pay first, a person you could name and not a market. Ask: when does the pain hit, what do they use today instead (try it yourself), and what does it cost them in time or money.

## Promise and limits
North star in one sentence: *For WHO who PAIN, PRODUCT PROMISE*, with no "and". At least three tempting non-goals. Record them (the command prints one line each):
```sh
open-adhd set who "…" && open-adhd set pain "…" && open-adhd set promise "…"
open-adhd set north "For … who …, … ."
open-adhd set nongoal "…"   # three or more
```

## Channel, decided before building
Bullseye: list channels (communities where the person already is, content or search, direct outreach, marketplaces, integrations, an existing audience), test three cheaply, focus on one. Record it with `open-adhd set channel "…"`.

## Customer journey, one line per step
| Step | Question |
|---|---|
| Find | Where do they first hear of it? |
| Try | What must happen in the first five minutes (the "aha")? |
| Keep | Why come back next week? |
| Pay | For what, when, how much? |
| Tell | Why tell a friend? |

The weakest step is usually the real product risk; name it in the answer.

## Repository agreement and evidence
- If README, PRD, landing copy or pricing in code disagree, list each contradiction as `file · claim` and ask which is true. The answer goes into the file that was wrong.
- Commitment beats compliments: a waitlist signup, a preorder, a booked call or an intro to a peer. Write what was actually observed next to the claim; do not record evidence that did not happen. (`open-adhd gate tick commitment --evidence "…"` still records it for the stage gate until gates are removed; the person ticks it.)
