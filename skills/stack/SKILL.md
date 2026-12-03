---
name: stack
description: Lay foundations and pick a boring, borrowed tech stack — existing open source and templates first, reference sites, design tokens and systems, UI/UX flows, backend, data, and hosting — as a one-page architecture with ways for the agent to verify its work. Use when asked "what stack", "how should I structure this", "design system / tokens", "UI flow", "where do I host", "database / backend", or when stuck on a technical hurdle. Step 3 of the open-adhd workflow.
license: MIT
compatibility: "Requires Node >= 20 and open-adhd CLI or open-adhd-mcp"
allowed-tools: "openadhd_state openadhd_act openadhd_codemode"
metadata:
  version: "0.5.0"
  stage: "prove"
  companion-agent: "agents/sharpener.md"
---

# /open-adhd:stack — boring, borrowed, verifiable

## 0. Load Live State
Call `openadhd_state` (fallback: `open-adhd status --json`). A builder's biggest risk is not a slow stack; it is an unfinished one. Read only the reference you need:

| Need | Reference |
|---|---|
| What to settle before coding | [references/FOUNDATIONS.md](references/FOUNDATIONS.md) |
| Default stack by product type & reference sites | [references/STACKS.md](references/STACKS.md) |
| Design tokens and design system | [references/DESIGN-SYSTEM.md](references/DESIGN-SYSTEM.md) |
| UI/UX flows, states, visual QA | [references/UIUX.md](references/UIUX.md) |
| Backend, data, auth, payments, hosting, backups | [references/BACKEND-INFRA.md](references/BACKEND-INFRA.md) |

## 1. Reuse Before Building
Search order: existing product (integrate?) -> open source & starters -> official templates/examples -> component libraries -> single-purpose libraries. Check license, last release, issue health, docs, and footprint. Log picks in `.openadhd/refs.md`.

## 2. One-Page Architecture (`docs/ARCHITECTURE.md`)
Keep it to one page and get user approval:
- Core flow in 5–7 steps (from `/open-adhd:aim`) and screens for that flow only
- 3–6 stored entities and relations
- **Buy** auth, payments, email, hosting, AI APIs; **build** only the core differentiator
- Where it runs, how it updates, and **how the agent verifies its work** (exact test command, screenshot script, or sample inputs)
- One repo, one deploy, modules grouped by feature; inside a team repo, the repository's own architecture rules take precedence.

## 3. Lower the Hurdles
- First task = one whose output you can see or test immediately (SQLite/in-memory before distributed infra if it reaches a demo sooner).
- Stuck > 1 hour: smallest repro -> issue tracker -> official docs/examples -> run the `open-adhd-sharpener` agent (`agents/sharpener.md`) with exact error and version.
- Want to understand a subsystem rather than just generate it? Switch to `/open-adhd:learn`.

## Always
- Reply in the user's language, plain words; one question at a time with a recommended default.
- Back claims with evidence (file, command, link, person); read official docs for the version in use; say "unknown" when unverified.
- Turn recurring agent mistakes into guards: `open-adhd lesson "<mistake>" --rule "<rule>"`.
