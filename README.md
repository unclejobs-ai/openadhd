# Keel

**Keep product builds on course.** A philosophy-first harness for coding agents (Claude Code, Codex, OpenCode, Pi / Oh My Pi).

A keel doesn't make a boat faster. It keeps the wind from pushing it sideways. Keel does the same for a builder and their agents: one north star, one stage at a time, a scope budget, decision receipts, and a last mile that actually gets finished.

> 한국어: 제품을 만들 때 옆으로 새지 않게 잡아 주는 하네스. 철학은 [PHILOSOPHY.md](PHILOSOPHY.md), 단계와 관문은 [ROADMAP.md](ROADMAP.md), 구조는 [DESIGN.md](DESIGN.md).

## Why
We reviewed five of our own products in one day. All five got the same verdict — *focus* — and failed the same ways: the target user drifted between docs, scope kept growing, launches stalled on signing / payments / update feeds, CI was missing, and versions disagreed. The code was good. Nothing kept the direction. Keel is that missing piece.

## What it does
| | |
|---|---|
| **Compass** | Every prompt starts with 3 lines: north star, current stage, active bets. |
| **Five stages + gates** | frame → prove → ship → learn → grow. Gates need evidence; forcing past one writes a decision receipt. |
| **Scope budget** | Max 3 active bets, each with the paths it may touch. Edits outside them get a nudge; in the ship stage new files outside them are blocked (feature freeze). |
| **Detour protocol** | `keel park "<idea>"` — keep the idea, keep the course. |
| **Decision receipts** | `keel decide` — question, options, choice, why, how to undo. |
| **Last-mile check** | `keel check` finds empty payment IDs, personal paths, private IPs, version drift, missing CI, piles of uncommitted work. |
| **Guards** | Irreversible commands (rm -rf, force push, reset --hard, DB drops) are blocked once until the target is shown. One heavy job per machine (`keel heavy run --`). |
| **7 skills, not 3,000** | keel · keel-frame · keel-scope · keel-decide · keel-evidence · keel-ship · keel-review |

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
keel bet add "Agent inbox v1" --paths "src/inbox/**"
keel check && keel gate
```

## Status
v0.1.0 — first version. See DESIGN.md for what is verified per platform.