---
name: keel-architect
description: Help beginners lay foundations and pick the tech stack — boring defaults, existing open source and templates, reference and sample sites, design tokens and a design system, UI/UX flows, backend, data and hosting/infra — in a one-page architecture with ways for the agent to verify its work. Use when asked "what stack", "how should I structure this", "design system / tokens", "UI flow", "where do I host", "database / backend", "is there a library or example for this", or when stuck on a technical hurdle. Not for deciding what to build (keel-frame) or whether (keel-pretotype).
---

# keel-architect — boring, borrowed, verifiable

Reply in the user's language. A beginner's biggest risk is not a slow stack; it's an unfinished one. Prefer boring technology, managed services and things that already exist. Read only the reference you need:

| Need | Read |
|---|---|
| What to settle before coding (repo, CI-lite, tokens, AGENTS.md, verify scripts, analytics plan, naming) | [FOUNDATIONS.md](FOUNDATIONS.md) |
| Default stack by product type, where to find references | [STACKS.md](STACKS.md) |
| Design tokens and a design system (one set: color, spacing, type, radius, motion) | [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) |
| UI/UX: flows, screen states, familiar patterns, accessibility, visual QA | [UIUX.md](UIUX.md) |
| Backend, data, auth, payments, jobs, hosting, environments, backups | [BACKEND-INFRA.md](BACKEND-INFRA.md) |

## 1. Look for what exists before building (owner canon A15)
Order: existing products (integrate?) → open source and starters → official templates/examples → component/block libraries and UI references → a library for each hard part. Evaluate: license, last commit/release, issue health, docs, maintainers, size. Read the official docs of the version you'll use (A30). Record finds in `.keel/refs.md`.

## 2. One-page architecture (docs/ARCHITECTURE.md, with approval)
1. Core user flow in 5–7 steps (from keel-frame's journey). 2. Screens for that flow only. 3. Data: 3–6 things stored and their relations. 4. **Buy vs build:** buy auth, payments, email, hosting, AI API; build only the core. 5. Where it runs, how it's deployed and updated. 6. **How the agent verifies its work:** test command, screenshot script, sample inputs.
Shape: one repo, one deploy, modules by feature (modular monolith). No microservices, custom auth or custom billing.

## 3. Lower the hurdles
- First task = one whose result you can see (a screen) or test (a unit test). Thinnest end-to-end slice first; in-memory or SQLite before a "real" database if that reaches a demo sooner.
- Stuck > 1 hour: smallest reproduction → issue tracker → official docs/examples → ask an agent with the exact error and versions.
- Split planning and execution into separate agent sessions; small, verifiable tasks; write the skeleton (names + TODOs) yourself and let the agent fill it.
- Inside a team/company repo, its own architecture rules win (e.g. UncleJobs: `ss-arch`, canon A16).
- Want to *understand* a part rather than just get it? Switch to keel-gyeokmul learning mode.
