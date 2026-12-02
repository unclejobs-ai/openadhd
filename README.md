# Keel

**Keep product builds on course.** A philosophy-first harness for coding agents (Claude Code, Codex, OpenCode, Pi / Oh My Pi).

A keel doesn't make a boat faster. It keeps the wind from pushing it sideways. Keel does the same for a builder and their agents. It is both an **inspector** (what's wrong, with evidence) and a **mentor** (the way through): who to build for and how they'll find you, how to test demand before building, which boring stack and existing open source to borrow, how to keep a demo in sight so you don't burn out, and how to finish the last mile.

> 한국어: 제품을 만들 때 옆으로 새지 않게 잡아 주는 하네스. 철학은 [PHILOSOPHY.md](PHILOSOPHY.md), 단계와 관문은 [ROADMAP.md](ROADMAP.md), 구조는 [DESIGN.md](DESIGN.md).

## Why
We reviewed five of our own products in one day. All five got the same verdict — *focus* — and failed the same ways: the target user drifted between docs, scope kept growing, launches stalled on signing / payments / update feeds, CI was missing, and versions disagreed. The code was good. Nothing kept the direction. Keel is that missing piece.

## What it does
| | |
|---|---|
| **Compass** | Every prompt starts with 3 lines: north star, current stage, active bets. |
| **Five stages + gates** | frame → prove → ship → learn → grow. Gates need evidence; forcing past one writes a decision receipt. |
| **Scope budget** | One active bet (two queued), each with paths and a 2-week appetite. Edits outside get one nudge per path; in the ship stage new files outside are blocked (feature freeze). |
| **Verdicts** | `keel verdict continue / narrow / pivot / stop` — stopping is progress. |
| **Momentum** | `keel demo` (1–2 demos a week), `keel lesson` turns each agent mistake into an AGENTS.md rule (harness engineering, after Mitchell Hashimoto). |
| **Pull verdicts (격물)** | `keel today "<one thing>"` and `keel pull "<new tool/idea>" --verdict take/defer/drop` after a 5-step check (doubt · delete · simplify · speed · automate). Prompts and installs that look like a pull trigger it automatically. |
| **Learning mode** | Ask-before-tell sessions on concepts, articles and code; do-it-twice, understand-or-revert. |
| **Decision receipts** | `keel decide` — question, options, choice, why, how to undo. |
| **Last-mile check** | `keel check` finds empty payment IDs, personal paths, private IPs, version drift, missing CI, piles of uncommitted work. |
| **Guards** | Irreversible commands are blocked until the exact target is shown and named; deleting /, home or outside the project can't be confirmed by an agent. One heavy job per machine (`keel heavy run --` queues). Only a human can turn Keel off. |
| **Repo check** | missing CI, empty payment IDs, secrets, personal paths, private IPs, version drift, stale uncommitted work, too many active branches, code changed without tests. |
| **7 skills, not 3,000** | keel (mentor + router) · keel-frame (customer, channel, journey) · keel-pretotype (test demand, deadlines) · keel-architect (foundations, stacks, design tokens & system, UI/UX, backend & hosting, open source) · keel-gyeokmul (30-second pull verdicts, one thing a day, learning mode) · keel-ship · keel-rhythm (demos, rhythm, rescue) |

Keel never phones home, writes only to `.keel/` in your repo (and `~/.keel/heavy.lock`), and fails open. Turn it off with `KEEL_OFF=1` or a `.keel/off` file.

## Install
```sh
git clone <this repo> ~/project/keel && cd ~/project/keel
node install.mjs            # dry run: shows every file it would touch
node install.mjs --apply    # symlinks skills/plugins, merges Codex hooks (with backup)
```
Claude Code: `/plugin marketplace add ~/project/keel` then `/plugin install keel@keel`.

## Use
```sh
cd your-product && keel init
keel set north "For solo Mac devs juggling 3+ agents, X shows which agent needs them now."
keel set nongoal "No team features before 10 paying users"
keel bet add "Agent inbox v1" --paths "src/inbox/**" --weeks 2
keel check && keel gate
```

## Status
v0.2.0 — integrations checked against each agent's official docs; end-to-end runs in all four agents are the next step. See DESIGN.md.