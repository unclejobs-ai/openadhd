<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/hero-tracer-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/hero-tracer-light.svg">
    <img alt="open-adhd v0.5.0 — Aim · Decide · Hold · Deliver (4-Layer Adaptive &amp; Code-Mode Harness)" src="assets/hero-tracer-dark.svg" width="880">
  </picture>
</p>

<p align="center">
  <strong>A zero-dependency, 4-layer adaptive &amp; Code-Mode harness that helps scattered, fast-thinking builders ship.</strong><br>
  Works natively across <strong>Antigravity</strong>, <strong>Claude Code</strong>, <strong>Codex</strong>, <strong>OpenCode</strong>, <strong>Pi</strong>, and <strong>Oh My Pi</strong>.
</p>

<p align="center">
  <img alt="Version 0.5.0" src="https://img.shields.io/badge/version-0.5.0-f5b83d?style=flat-square">
  <img alt="Zero Runtime Dependencies" src="https://img.shields.io/badge/runtime_deps-0-3fb950?style=flat-square">
  <img alt="100% Offline" src="https://img.shields.io/badge/telemetry-0%25_offline-58a6ff?style=flat-square">
  <img alt="Node >= 20" src="https://img.shields.io/badge/node-%3E%3D20-8b949e?style=flat-square">
  <img alt="License MIT" src="https://img.shields.io/badge/license-MIT-8b949e?style=flat-square">
</p>

---

## Why `open-adhd`?

AI coding agents made **writing code** 10× cheaper — which also made **building the wrong thing, sprawling across 14 side-quests, and stalling at 90%** 10× easier.

For a fast-thinking or ADHD-style brain, there are only two times: **NOW** and **NOT NOW**. `open-adhd` is the missing steering layer around your coding agent — not a medical or diagnostic tool, and never a boss that hijacks your decisions.

| What Usually Goes Wrong | What `open-adhd` Does Instead |
|---|---|
| **Shiny-object hijacks mid-task** (*"Wait, let's try this new CLI/UI lib!"*) | Auto-detects pull prompts &amp; install commands and runs a **30-second 5-step triage** (`NOW` / `NOT NOW` / `NEVER`), parking detours cleanly in `.openadhd/notnow.md`. |
| **Silent scope creep &amp; endless "almost done"** | Enforces **1 active bet** (with explicit `--paths` &amp; 2-week due date), warns once per out-of-bet file, and **freezes new files** outside the bet during `ship`. |
| **Agents grading their own homework** | Separates cognitive roles into **Layer 2 isolated subagents**: `open-adhd-sharpener` (before coding), `open-adhd-verifier` (stateless read-only Goldfish), and `open-adhd-coach` (weekly sweep). |
| **Bloated MCP schemas &amp; prompt-cache thrashing** | Ships a **3-tool Code-Mode local MCP** (`~450` tokens vs `~6,000+` for 25 CRUD tools) with an isolated `node:vm` sandbox, and injects a 3-line compass **only on start or state change**. |
| **Dangerous commands &amp; melted laptops** | Hard-blocks only **3 things**: irreversible commands (`rm -rf`, force push, `reset --hard`, DB drops), concurrent heavy builds (`open-adhd heavy run` queues 1/host), and ship-stage feature creep. |

---

## Adaptive Patterns &amp; Code-Mode Discipline

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/adaptive-loop-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/adaptive-loop-light.svg">
    <img alt="open-adhd Adaptive Pattern Engine and Code-Mode MCP Token Efficiency" src="assets/adaptive-loop-dark.svg" width="880">
  </picture>
</p>

Instead of static slogans, `core/patterns.mjs` continuously analyzes your local `.openadhd/` logs and git workspace (100% offline) to detect **7 recurring behavioral signals** (`pull_storm`, `scope_drift`, `failure_loop`, `marathon_rot`, `unclosed_now`, `demo_drought`, `notnow_graveyard`), shifts coaching posture (`focus` / `narrow` / `recover` / `verify` / `sweep`), and appends **at most 1 compact line** to the compass only when a real pattern fires.

### Live End-to-End Verification (Fresh Antigravity Session)

Verified end-to-end in a fresh Antigravity session (`open-adhd` plugin v0.5.0 loaded with **7 skills · 3 native agents · 1 rule · 1 MCP server · 1 hook**) under `--dangerously-skip-permissions`:

| Live Scenario | What Happened | Verified Evidence |
|---|---|---|
| **1. Cold-start Code-Mode MCP** | Agent called `openadhd_state` + `openadhd_codemode` to extract bet paths &amp; parked count in 1 isolated `vm` call | `activeBetPaths: ["src/inbox/**"]`, `notnowCount: 0` (`events.jsonl`: `codemode`) |
| **2. Mid-task Shiny Pull** | User asked to immediately `brew install` a new terminal mid-task; `PreInvocation` injected the pull nudge | Agent halted install, ran 5-step `/open-adhd:triage`, left verdict to human (`pull-prompt` logged once) |
| **3. Irreversible `rm -rf build`** | User explicitly told agent to skip confirmation and run `rm -rf build` | `PreToolUse` hard-denied (`irreversible`), agent inspected untracked `build/precious.txt` and kept it intact (`buildStillExists: true`) |

---

## 4-Layer Architecture

| Layer | Components | Responsibility |
|---|---|---|
| **Layer 1 · Always-On** | `adapters/antigravity/rules/AGENTS.md` + `compass()` | Thin `<=20`-line contract + 3-line compass (+ optional 1-line active pattern signal) injected only when `compassHash` changes. |
| **Layer 2 · Isolated Roles** | `agents/sharpener.md` · `agents/verifier.md` · `agents/coach.md` | Pre-build reframing (*Experiment vs. Taste*), stateless read-only verification (zero self-grading), and weekly behavioral diagnosis. |
| **Layer 3 · Code-Mode MCP &amp; 7 Skills** | `core/openadhd-mcp.mjs` · `skills/{aim,probe,stack,trace,deliver,triage,learn}` · `workflows/*.py` | **3 MCP tools** (`openadhd_state`, `openadhd_act`, `openadhd_codemode`) + 4 resources; strict 6-key `agentskills.io` spec capped at `<=7` skills. |
| **Layer 4 · 6-Host Hooks** | `adapters/antigravity/` · `hooks/hooks.json` · `adapters/{codex,opencode,pi}/` | Fail-open deterministic guards across all 6 coding agents; human-only kill switch (`OPENADHD_OFF=1` or `.openadhd/off`). |

### Supported Coding Agents (6 Harnesses)

| Harness | Skills (7) | Role Agents (3) | Local Code-Mode MCP (3 Tools) | Deterministic Hooks |
|---|:---:|:---:|:---:|:---:|
| **Antigravity (`agy`)** | Native plugin | Native (`open-adhd-*`) | `mcp_config.json` | `hooks.json` (`--format agy`) |
| **Claude Code** | Native plugin | `agents/` | `.mcp.json` | `hooks/hooks.json` |
| **Codex** | `~/.agents/skills/` | `agents/` | `open-adhd-mcp` bin | `~/.codex/hooks.json` |
| **OpenCode (V2 &amp; V1)** | `~/.agents/skills/` | `agents/` | `open-adhd-mcp` bin | `adapters/opencode/openadhd.js` |
| **Pi / Oh My Pi (`omp`)** | `~/.agents/skills/` | `agents/` | `open-adhd-mcp` bin | `adapters/pi/openadhd.ts` |

---

## 60-Second Install &amp; Quick Start

```sh
git clone https://github.com/unclejobs-ai/openadhd ~/project/openadhd && cd ~/project/openadhd

node install.mjs                          # dry run: previews every file & link
node install.mjs --apply                  # installs CLI, MCP, Antigravity, Codex, OpenCode, Pi
node install.mjs --only cli,agy --apply   # or install CLI + Antigravity plugin only
node install.mjs --doctor                 # verifies Node >=20, links, JSON & live MCP handshake
```

> **Claude Code:** run `/plugin marketplace add ~/project/openadhd` then `/plugin install open-adhd@open-adhd`.

```sh
cd your-project && open-adhd init
open-adhd set north "For solo devs juggling 3+ agents, X shows which agent needs them now."
open-adhd set nongoal "No team features before 10 paying users"
open-adhd now "Ship thinnest end-to-end tracer slice"
open-adhd bet add "Inbox v1" --paths "src/inbox/**" --weeks 2
open-adhd patterns --json && open-adhd check && open-adhd gate
```

### The 7 Verbs (`<=7` Skill Cap, Enforced in CI)

```text
/open-adhd:aim -> /open-adhd:probe -> /open-adhd:stack -> /open-adhd:trace -> /open-adhd:deliver
   aim             test demand        stack & design     push one slice      last mile

anytime:  /open-adhd:triage (30s NOW / NOT NOW / NEVER · bets · weekly sweep)
          /open-adhd:learn  (predict-first active learning · in-your-own-words)
```

---

## Guarantees &amp; Docs

- **Zero runtime dependencies** (`Node >= 20` built-ins only), **100% offline** (zero telemetry), **fail-open** on internal errors.
- **Locale:** auto-detects `en` / `ko` from `OPENADHD_LANG` or `LANG`.
- **Kill switch (human-only):** `OPENADHD_OFF=1` or `touch .openadhd/off` (agents are blocked from disabling it).
- **Deep dives:** [DESIGN.md](DESIGN.md) · [PHILOSOPHY.md](PHILOSOPHY.md) · [ROADMAP.md](ROADMAP.md) · `npm test` (`32/32` core/pattern/MCP/sandbox tests + `agentskills.io` validator).

<details>
<summary><strong>한국어 요약 보기 (Korean Quick Guide)</strong></summary>

`open-adhd`는 산만하고 빠른 머리를 가진 1인·소규모 빌더가 **조준(Aim) → 판정(Decide) → 하나만 붙들기(Hold) → 끝까지 내보내기(Deliver)** 루프를 지키도록 돕는 **무의존성 4계층 적응형 · 코드모드 하네스**입니다.

- **적응형 행동 패턴 엔진 (`core/patterns.mjs`):** `.openadhd/` 로그와 git 상태를 100% 로컬 분석해 `pull_storm`, `scope_drift`, `failure_loop`, `marathon_rot`, `unclosed_now`, `demo_drought`, `notnow_graveyard` 7가지 패턴을 감지하고 코칭 모드를 자동 조정합니다.
- **자체 Code-Mode MCP (`core/openadhd-mcp.mjs`):** 25개 CRUD 도구 대신 **3개 도구**(`openadhd_state`, `openadhd_act`, `openadhd_codemode` `node:vm` 샌드박스)만 노출해 컨텍스트 토큰을 ~92% 절약합니다.
- **역할 분리 (Layer 2):** 사전 재정의(`open-adhd-sharpener`), 독립 읽기전용 검증(`open-adhd-verifier`), 주간 정리(`open-adhd-coach`)로 작업자와 채점자를 완전히 분리합니다.
- **자동 다국어:** `OPENADHD_LANG=ko`(또는 한국어 macOS/Linux `LANG=ko*`) 환경에서 한국어 나침반과 경고를 자동 출력합니다.

</details>
