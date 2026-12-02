# openadhd — Aim · Decide · Hold · Deliver

**A harness that helps scattered, fast-thinking builders ship.** For coding agents: Claude Code, Codex, OpenCode, Pi / Oh My Pi. Public name: `openadhd`. Not a medical or diagnostic tool.

A tracer bullet flies all the way and shows where it landed, so you can correct your aim. openadhd turns building a product into that loop:

```
/openadhd:aim → /openadhd:probe → /openadhd:stack → /openadhd:trace → /openadhd:deliver
  aim         test demand    stack & design   push one thin path   last mile
anytime: /openadhd:triage (NOW · NOT NOW · NEVER, decisions, weekly sweep) · /openadhd:learn (learning mode)
```

For an ADHD brain there are two times: **NOW** and **NOT NOW**. openadhd keeps exactly one NOW, gives every pull toward a new tool or idea a 30-second verdict, and guards the few things that must never happen (irreversible commands, a melted machine, features during a launch freeze).

> 한국어: 산만하고 빠른 빌더가 끝까지 내보내게 돕는 하네스. 철학은 [PHILOSOPHY.md](PHILOSOPHY.md), 단계와 관문은 [ROADMAP.md](ROADMAP.md), 구조는 [DESIGN.md](DESIGN.md).

## Why
We reviewed five of our own products in one day. All five got the same verdict — *focus* — and failed the same ways: the target user drifted between docs, scope kept growing, launches stalled on signing / payments / update feeds, CI was missing, and versions disagreed. The code was good. Nothing kept the direction. openadhd is that missing piece.

## What it does
| | |
|---|---|
| **Live status** | Each skill injects `openadhd status` when it runs; hooks add it at session start and when it changes (stage, north star, active bet, NOW). |
| **Five stages + gates** | frame → prove → ship → learn → grow. Gates need evidence; forcing past one writes a decision receipt. |
| **Scope budget** | One active bet (two queued), each with paths and a 2-week appetite. Edits outside get one nudge per path; in the ship stage new files outside are blocked (feature freeze). |
| **Verdicts** | `openadhd verdict continue / narrow / pivot / stop` — stopping is progress. |
| **Momentum** | `openadhd demo` (1–2 demos a week), `openadhd lesson` turns each agent mistake into an AGENTS.md rule (harness engineering, after Mitchell Hashimoto). |
| **NOW · NOT NOW · NEVER** | `openadhd now "<one thing>"`; `openadhd triage "<new tool/idea>" --verdict now/notnow/never` after a 5-step check (doubt · delete · simplify · speed · automate). Prompts and installs that look like a pull trigger it automatically. Forked from the owner's gyeokmul. |
| **Learning mode** | Ask-before-tell sessions on concepts, articles and code; do-it-twice, understand-or-revert. |
| **Decision receipts** | `openadhd decide` — question, options, choice, why, how to undo. |
| **Last-mile check** | `openadhd check` finds empty payment IDs, personal paths, private IPs, version drift, missing CI, piles of uncommitted work. |
| **Guards** | Irreversible commands are blocked until the exact target is shown and named; deleting /, home or outside the project can't be confirmed by an agent. One heavy job per machine (`openadhd heavy run --` queues). Only a human can turn openadhd off. |
| **Repo check** | missing CI, empty payment IDs, secrets, personal paths, private IPs, version drift, stale uncommitted work, too many active branches, code changed without tests. |
| **7 skills, one verb each** | aim (customer, channel, journey) · probe (test demand, deadlines, verdicts) · stack (foundations, stacks, design tokens & system, UI/UX, backend & hosting, open source) · trace (NOW, tracer bullet, weekly demos, rescue) · deliver (last mile) · triage (NOW / NOT NOW / NEVER, bets, decisions, weekly sweep) · learn (ask-before-tell learning mode) |

openadhd never phones home, writes only to `.openadhd/` in your repo (and `~/.openadhd/heavy.lock`), and fails open. Turn it off with `OPENADHD_OFF=1` or a `.openadhd/off` file.

## Install
```sh
git clone <this repo> ~/project/openadhd && cd ~/project/openadhd
node install.mjs            # dry run: shows every file it would touch
node install.mjs --apply    # symlinks skills/plugins, merges Codex hooks (with backup)
```
Claude Code: `/plugin marketplace add ~/project/openadhd` then `/plugin install openadhd@openadhd`.

## Use
```sh
cd your-product && openadhd init
openadhd set north "For solo Mac devs juggling 3+ agents, X shows which agent needs them now."
openadhd set nongoal "No team features before 10 paying users"
openadhd bet add "Agent inbox v1" --paths "src/inbox/**" --weeks 2
openadhd check && openadhd gate
```

## Status
v0.2.0 — integrations checked against each agent's official docs; end-to-end runs in all four agents are the next step. See DESIGN.md.