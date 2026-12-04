<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/hero-tracer-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/hero-tracer-light.svg">
    <img alt="OpenAdhd — Aim · Decide · Hold · Deliver" src="assets/hero-tracer-dark.svg" width="880">
  </picture>
</p>

<h1 align="center">OpenAdhd</h1>

<p align="center">
  <strong>Keeps you and your coding agent on one thing until it ships.</strong><br>
  Works with Claude Code, Antigravity, Codex, OpenCode, Pi, and Oh My Pi.
</p>

<p align="center">
  <img alt="Version 0.5.0" src="https://img.shields.io/badge/version-0.5.0-f5b83d?style=flat-square">
  <img alt="Zero runtime dependencies" src="https://img.shields.io/badge/runtime_deps-0-3fb950?style=flat-square">
  <img alt="Offline, no telemetry" src="https://img.shields.io/badge/telemetry-none-58a6ff?style=flat-square">
  <img alt="Node >= 20" src="https://img.shields.io/badge/node-%3E%3D20-8b949e?style=flat-square">
  <img alt="License MIT" src="https://img.shields.io/badge/license-MIT-8b949e?style=flat-square">
</p>

## Why

Coding agents made writing code cheap. They also made it cheap to build the wrong thing, start ten side quests, and stall at 90%.

For a fast, easily pulled brain there are two times: **NOW** and **NOT NOW**. OpenAdhd sits around your coding agent and holds that line. It is not a medical or diagnostic tool, and it never decides for you.

## What it does

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/flow-triage-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/flow-triage-light.svg">
    <img alt="A new pull goes through a 30-second triage and becomes NOW, NOT NOW, or NEVER" src="assets/flow-triage-dark.svg" width="720">
  </picture>
</p>

| When this happens | OpenAdhd does this |
|---|---|
| A new tool or idea pulls you mid-task | Shows your current NOW and offers a 30-second triage: **NOW**, **NOT NOW**, or **NEVER**. Parked ideas go to `.openadhd/notnow.md`. |
| Scope creeps | Keeps one active bet with file paths and a due date. Warns once when an edit lands outside it. |
| The agent grades its own work | Hands planning, verification, and the weekly review to three separate agents. |
| A command cannot be undone | Blocks `rm -rf`, force push, `git reset --hard`, and database drops until the exact target has been shown. |
| Two heavy builds start at once | Queues them, one per machine. |
| You are about to release | Freezes new files outside the active bet during the `ship` stage. |

## Quick start

```sh
git clone https://github.com/unclejobs-ai/openadhd ~/project/openadhd && cd ~/project/openadhd

node install.mjs             # dry run: lists every file and link
node install.mjs --apply     # install the CLI, MCP server, and agent adapters
node install.mjs --doctor    # check Node, links, JSON, and the MCP handshake
```

To install only some parts, pass `--only`, for example `node install.mjs --only cli,agy --apply`.

**Claude Code**

```text
/plugin marketplace add ~/project/openadhd
/plugin install open-adhd@open-adhd
```

**In your project**

```sh
open-adhd init
open-adhd set north "For solo devs juggling 3+ agents, X shows which agent needs them now."
open-adhd set nongoal "No team features before 10 paying users"
open-adhd now "Ship the thinnest end-to-end slice"
open-adhd bet add "Inbox v1" --paths "src/inbox/**" --weeks 2
```

## The seven skills

Five steps in order, two you can use at any time.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/flow-loop-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/flow-loop-light.svg">
    <img alt="aim, probe, stack, trace, deliver in order; triage and learn at any time" src="assets/flow-loop-dark.svg" width="720">
  </picture>
</p>

| Skill | Use it to |
|---|---|
| `/open-adhd:aim` | Name the person, their pain, the promise, and what you will not build. |
| `/open-adhd:probe` | Test demand cheaply and set a deadline and kill criteria. |
| `/open-adhd:stack` | Pick a boring, borrowed stack and write a one-page architecture. |
| `/open-adhd:trace` | Push one thin slice end to end and demo it. |
| `/open-adhd:deliver` | Finish the last mile: signing, payments, updates, a clean-machine rehearsal. |
| `/open-adhd:triage` | Decide NOW / NOT NOW / NEVER in 30 seconds. Also bets and the weekly sweep. |
| `/open-adhd:learn` | Understand a concept or a piece of code: predict first, then try it. |

## Guards

Only these are hard blocks. Everything else is a one-line note.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/flow-guard-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/flow-guard-light.svg">
    <img alt="Safe commands run; irreversible ones need the target shown and confirmed; root, home, and outside paths are human only" src="assets/flow-guard-dark.svg" width="720">
  </picture>
</p>

- **Irreversible commands.** Show the target first, then re-run the command ending with `# open-adhd:confirmed <target>`.
- **Root, home, and paths outside the project.** An agent cannot confirm these. Run them yourself.
- **A second heavy job.** Wait, or queue it with `open-adhd heavy run -- <cmd>`.
- **New files outside the active bet during `ship`.**

To turn everything off, set `OPENADHD_OFF=1` or `touch .openadhd/off`. Only a human can do this; agents are blocked from it. Guards fail open: if OpenAdhd itself breaks, your tools keep working.

## How it works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/adaptive-loop-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/adaptive-loop-light.svg">
    <img alt="OpenAdhd pattern engine and MCP server" src="assets/adaptive-loop-dark.svg" width="880">
  </picture>
</p>

| Layer | What it is | Where |
|---|---|---|
| 1 · Compass | Three lines of state (stage, north star, bet, NOW), injected at session start and when the state changes. | `core/openadhd.mjs` |
| 2 · Role agents | `open-adhd-sharpener` (before building), `open-adhd-verifier` (independent check), `open-adhd-coach` (weekly sweep). | `agents/` |
| 3 · Skills and MCP | Seven skills and a local MCP server with three tools: `openadhd_state`, `openadhd_act`, `openadhd_codemode`. | `skills/` · `core/openadhd-mcp.mjs` |
| 4 · Hooks | Deterministic guards before and after tool calls. | `hooks/` · `adapters/` |

The pattern engine (`core/patterns.mjs`) reads your local `.openadhd/` logs and git state and looks for seven signals: `pull_storm`, `scope_drift`, `failure_loop`, `marathon_rot`, `unclosed_now`, `demo_drought`, and `notnow_graveyard`. When one fires, it adds a single line to the compass. Nothing leaves your machine.

## Supported agents

| Agent | Skills | Role agents | MCP server | Hooks |
|---|---|---|---|---|
| Claude Code | Plugin | Plugin | `.mcp.json` | `hooks/hooks.json` |
| Antigravity (`agy`) | Plugin | Plugin | `mcp_config.json` | `adapters/antigravity/hooks.json` |
| Codex | `~/.agents/skills/` | `agents/` | `open-adhd-mcp` | `~/.codex/hooks.json` |
| OpenCode | `~/.agents/skills/` | `agents/` | `open-adhd-mcp` | `adapters/opencode/openadhd.js` |
| Pi / Oh My Pi | `~/.agents/skills/` | `agents/` | `open-adhd-mcp` | `adapters/pi/openadhd.ts` |

## Good to know

- **No runtime dependencies.** Node 20 or newer, built-ins only.
- **Offline.** No telemetry, no network calls.
- **English and Korean.** Picked from `OPENADHD_LANG` or `LANG`.
- **Names.** The product is OpenAdhd. The command and plugin are `open-adhd`; state lives in `.openadhd/`.
- **Tests.** `npm test` runs the core, pattern, and MCP tests plus the skill validator.

More: [DESIGN.md](DESIGN.md) · [PHILOSOPHY.md](PHILOSOPHY.md) · [ROADMAP.md](ROADMAP.md)

<details>
<summary><strong>한국어 안내</strong></summary>

OpenAdhd는 쉽게 끌리는 빠른 머리를 가진 1인 · 소규모 빌더가 코딩 에이전트와 함께 **하나를 붙들고 끝까지 내보내도록** 돕는 도구입니다. 의료 · 진단 도구가 아니며, 결정은 항상 사람이 합니다.

- **NOW / NOT NOW / NEVER:** 새 것에 끌리면 지금 하는 일을 보여 주고 30초 판정을 권합니다. 미룬 것은 `.openadhd/notnow.md`에 쌓입니다.
- **내기(bet) 하나:** 경로와 기한이 있는 내기를 하나만 진행합니다. 밖의 파일을 고치면 한 번 알려 줍니다.
- **역할 분리:** 짓기 전 다듬기, 독립 검증, 주간 정리를 서로 다른 에이전트가 맡습니다.
- **가드:** 되돌릴 수 없는 명령은 대상을 먼저 보여 준 뒤에만 실행됩니다. 무거운 작업은 기기당 하나씩 줄을 섭니다.
- **끄기:** `OPENADHD_OFF=1` 또는 `touch .openadhd/off` (사람만 가능).
- **한국어:** `OPENADHD_LANG=ko` 또는 한국어 `LANG`이면 나침반과 경고가 한국어로 나옵니다.

</details>
