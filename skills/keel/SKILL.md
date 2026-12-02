---
name: keel
description: Keep a product build on course. Use at the start of any build session, when the user asks "what should I work on", when work starts drifting to a new feature or idea, before adding scope, or when a project has a .keel/ folder. Reads the project's north star, stage and active bets, and routes to the right Keel skill (frame, scope, decide, evidence, ship, review).
---

# Keel — stay on course

Keel is a small harness that keeps a builder (and you, the agent) moving in one direction until the product ships. Reply in the user's language.

## Start of every session
1. Run `keel status`. If it says there is no Keel state, offer `keel init` and then the **keel-frame** skill.
2. Read the compass: north star, stage, active bets, non-goals. Do only work that belongs to the current stage (see table).
3. If the user's request is outside the active bets, say so in one sentence and offer three choices: park it (`keel park`), swap it in as a bet (`keel bet add`, possibly finishing another), or consciously change direction (`keel decide`). Do not silently build it.

| Stage | Do | Not yet |
|---|---|---|
| 0 frame | who / pain / promise, evidence, competitors | code beyond a throwaway sketch |
| 1 prove | one end-to-end tracer bullet, one real user | more screens, settings, polish |
| 2 ship | signing, payments, updates, CI, error tracking, privacy | new features (freeze) |
| 3 learn | one metric, user conversations, fix first-run | features unrelated to the metric |
| 4 grow | one new bet at a time | more than the budget |

## Route to the right skill
- No north star, or the target user is unclear or inconsistent → **keel-frame**
- A new idea, "while we're at it", a second feature, a rewrite → **keel-scope**
- Choosing between options, changing direction, skipping a gate → **keel-decide**
- Making a claim about code, users, a library or a platform → **keel-evidence**
- Getting ready to release, or stuck "almost done" → **keel-ship**
- End of week, or the user feels lost → **keel-review**

## Hard rules the hooks enforce (explain them, don't fight them)
- Irreversible commands (rm -rf, force push, reset --hard, DB drops) are blocked once. Show the target first (ls, git log, row counts), then re-run with `# keel:confirmed <target>` appended.
- One heavy job per machine. Wrap builds, full test suites, Ghidra, docker builds in `keel heavy run -- <cmd>`. If another is running, wait or use another machine.
- In the ship stage, new files outside active bets are blocked (feature freeze).

## Never
- Never tick a gate without evidence. Never fabricate evidence.
- Never expand the skill set or the bet budget to "make room". Finish or park something.
