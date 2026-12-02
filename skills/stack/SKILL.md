---
name: stack
description: Lay foundations and pick a boring, borrowed tech stack — existing open source and templates first, reference and sample sites, design tokens and a design system, UI/UX flows, backend, data and hosting — as a one-page architecture with ways for the agent to verify its work. Use when asked "what stack", "how should I structure this", "design system / tokens", "UI flow", "where do I host", "database / backend", "is there a library or example for this", or when stuck on a technical hurdle. Step 3 of the openadhd workflow.
---

# /openadhd:stack — boring, borrowed, verifiable

## Where we are
!`openadhd status 2>/dev/null || echo "openadhd: no state in this repo yet (run openadhd init)"`

(If the line above shows a literal command instead of a status, run `openadhd status` yourself.)

A beginner's biggest risk is not a slow stack; it's an unfinished one. Read only the reference you need:

| Need | Read |
|---|---|
| What to settle before coding | [FOUNDATIONS.md](FOUNDATIONS.md) |
| Default stack by product type, where to find references | [STACKS.md](STACKS.md) |
| Design tokens and a design system | [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) |
| UI/UX: flows, states, familiar patterns, visual QA | [UIUX.md](UIUX.md) |
| Backend, data, auth, payments, hosting, backups | [BACKEND-INFRA.md](BACKEND-INFRA.md) |

## 1. Look for what exists before building
Order: existing products (integrate?) → open source and starters → official templates/examples → component libraries and UI references → a library for each hard part. Evaluate license, last release, issue health, docs, maintainers, size. Record finds in `.openadhd/refs.md`.

## 2. One-page architecture (docs/ARCHITECTURE.md, with approval)
Core flow in 5–7 steps (from /openadhd:aim) · screens for that flow only · 3–6 stored things and relations · **buy** auth, payments, email, hosting, AI API; **build** only the core · where it runs and updates · **how the agent verifies its work** (test command, screenshot script, sample inputs). One repo, one deploy, modules by feature.

## 3. Lower the hurdles
First task = one whose result you can see or test. Thinnest slice first (in-memory or SQLite before a "real" database if that reaches a demo sooner). Stuck > 1 hour: smallest repro → issue tracker → official docs/examples → ask an agent with exact error and versions. Write the skeleton (names + TODOs) yourself and let the agent fill it. Want to understand a part, not just get it? Use /openadhd:learn. Inside a team repo, its own architecture rules win (e.g. UncleJobs: `ss-arch`, canon A16).

## Always
- Reply in the user's language, in plain words; one question at a time with a recommended default.
- Back claims with evidence (file, command, link, person); read the official docs for the version in use; say "unknown" when unverified.
- When an agent mistake could recur, make a guard: `openadhd lesson "<mistake>" --rule "<rule>"` (harness engineering).
