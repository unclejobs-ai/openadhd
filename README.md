# openadhd — Aim · Decide · Hold · Deliver

**A zero-dependency, 4-layer adaptive & Code-Mode harness that helps scattered, fast-thinking builders ship.** Works across **6 coding-agent harnesses**: Antigravity (`agy`), Claude Code, Codex, OpenCode, Pi, and Oh My Pi. MIT licensed, 100% offline. Not a medical or diagnostic tool.

A tracer bullet flies all the way and shows where it landed, so you can correct your aim. `openadhd` turns building into that loop while observing your real behavioral patterns and adapting its coaching:

```text
/openadhd:aim -> /openadhd:probe -> /openadhd:stack -> /openadhd:trace -> /openadhd:deliver
   aim             test demand        stack & design     push one slice      last mile

anytime: /openadhd:triage (NOW · NOT NOW · NEVER · patterns · weekly sweep)
         /openadhd:learn  (predict-first active learning & in-your-own-words)
```

> 한국어 요약: 산만하고 빠른 빌더가 **조준 → 판정 → 하나만 붙들기(NOW) → 끝까지 내보내기**를 지키도록 돕는 무의존성 4계층 적응형 · 코드모드 하네스입니다. `OPENADHD_LANG=ko`(또는 `LANG=ko*`) 환경에서는 자동으로 한국어 출력을 제공합니다. 구조는 [DESIGN.md](DESIGN.md), 철학은 [PHILOSOPHY.md](PHILOSOPHY.md), 단계와 관문은 [ROADMAP.md](ROADMAP.md).

## 4-Layer Architecture (`v0.5.0`)

| Layer | What Lives Here | Why |
|---|---|---|
| **Layer 1 · Always-On** | Thin `AGENTS.md` contract + 3-line adaptive `compass()` | Injected at start and only when state/pattern hash changes (KV-cache friendly). |
| **Layer 2 · Isolated Roles** | `agents/sharpener.md` · `agents/verifier.md` · `agents/coach.md` | Separates pre-build reframing, stateless read-only verification (worker never grades itself), and weekly pattern coaching. |
| **Layer 3 · Code-Mode MCP & 7 Skills** | `core/openadhd-mcp.mjs` (3 tools + 4 resources) · 7 `agentskills.io` skills · `workflows/*.py` | Runs multi-step local queries inside an isolated `node:vm` sandbox in 1 turn instead of bloating context with 25 CRUD tools. |
| **Layer 4 · Deterministic Hooks** | `adapters/antigravity/` · Claude Code · Codex · OpenCode · Pi / omp | Fail-open guards on irreversible commands, heavy-job contention, ship feature freeze, scope drift, and 3x failure loops. |

## Adaptive Pattern Engine (`core/patterns.mjs`)

Instead of static slogans, `openadhd` analyzes `.openadhd/` logs and git state locally (zero network telemetry) to detect 7 recurring builder patterns and adapt its nudges:

- `pull_storm` (>=3 pulls/installs in 24h) · `scope_drift` (>=3 out-of-bet paths) · `unclosed_now` (NOW >24h or swapped >=2x)
- `failure_loop` (>=3 consecutive identical command failures) · `marathon_rot` (>=20 dirty files or >=40 tool calls)
- `demo_drought` (>7 days without a demo in `prove`/`ship`) · `notnow_graveyard` (>15 parked items)

Run `openadhd patterns [--json]` anytime, or query via `openadhd_state` / `openadhd_codemode`.

## Own Code-Mode MCP (`openadhd-mcp`)

Zero-dependency stdio JSON-RPC 2.0 server exposing **3 compact tools**:
1. `openadhd_state` — single-call snapshot (compass, stage, NOW, active bet, gate, patterns, optional repo check).
2. `openadhd_act` — typed, receipt-audited state mutations (`init`, `set`, `now`, `triage`, `bet_add`, `decide`, `verdict`, `demo`, `lesson`, `gate_tick`, `stage_next`).
3. `openadhd_codemode` — isolated read-only `node:vm` runner (`<=2000ms`, zero host `fs`/`process`/`net` references) exposing a typed `adhd` SDK to cross-query logs, patterns, and git diff scope in one turn.

## Install

```sh
git clone <this repo> ~/project/openadhd && cd ~/project/openadhd
node install.mjs                          # dry run: previews every link/file
node install.mjs --apply                  # installs CLI, MCP, Antigravity, Codex, OpenCode, Pi
node install.mjs --only cli,agy --apply   # install CLI + native Antigravity plugin only
node install.mjs --doctor                 # verify Node >=20, links, and live MCP handshake
```

Claude Code: `/plugin marketplace add ~/project/openadhd` then `/plugin install openadhd@openadhd` (auto-registers `.mcp.json`, hooks, and 7 skills).

## Quick Start

```sh
cd your-product && openadhd init
openadhd set north "For solo devs juggling 3+ agents, X shows which agent needs them now."
openadhd set nongoal "No team features before 10 paying users"
openadhd now "Ship thinnest tracer slice"
openadhd bet add "Agent inbox v1" --paths "src/inbox/**" --weeks 2
openadhd patterns --json && openadhd check && openadhd gate
```

Locale: auto-detects `en` / `ko` via `OPENADHD_LANG` or `LANG`. Kill switch (human-only): `OPENADHD_OFF=1` or `.openadhd/off`.

## Status

`v0.5.0` — zero runtime dependencies (`Node >= 20`), verified with `npm test` (core, adaptive pattern engine, stdio Code-Mode MCP + sandbox security tests, and `agentskills.io` validator).
