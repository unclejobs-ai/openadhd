---
name: keel-architect
description: Design a simple architecture and lower technical hurdles for beginners — boring default stacks, finding existing open source, templates, libraries, reference and sample sites before building, and a one-page architecture. Use when asked "what stack", "how should I structure this", "is there a library / example / template for this", or when stuck on a technical hurdle. Not for deciding what to build (keel-frame) or whether to build (keel-pretotype).
---

# keel-architect — boring, borrowed, verifiable

Reply in the user's language. A beginner's biggest risk is not a slow stack; it's an unfinished one. Prefer boring technology, managed services and things that already exist.

## 1. Before building anything: look for what exists (owner canon A15)
Search in this order and record finds in `.keel/refs.md` (name · link · why · license · last activity · date checked):
1. Existing products that already solve it (maybe integrate instead of build).
2. Open source projects and starters (GitHub search with `stars:>200 pushed:>YYYY-MM-DD`, awesome-* lists).
3. Official templates and examples of the chosen framework.
4. Component/block libraries and UI references (see STACKS.md).
5. Libraries for each hard part (auth, payments, editor, charts, PDF, sync…).
**Evaluate before adopting:** license (MIT/Apache fine; AGPL/GPL needs thought), last commit and release, open-issue health, docs quality, how many maintainers, size. Read the official docs for the version you'll use (A30).

## 2. Pick defaults, don't invent
Use [STACKS.md](STACKS.md) for boring defaults by product type (web SaaS, Mac app, CLI, browser extension, mobile, AI feature). Deviate only with a reason recorded via `keel decide`. Inside a team or company repo, its own architecture rules win (e.g. UncleJobs: `ss-arch`, canon A16).

## 3. One-page architecture (docs/ARCHITECTURE.md, with approval)
1. The core user flow in 5–7 steps (from keel-frame's journey).
2. Screens for that flow only.
3. Data: the 3–6 things you store and how they relate.
4. Services: what you **buy** (auth, payments, email, hosting, AI API) vs. what you **build** (only the core).
5. Where it runs and how it's deployed/updated.
6. How the agent verifies its work: test command, screenshot script, sample inputs.
Shape: one repo, one deploy, modules by feature (modular monolith). No microservices, no custom auth, no custom billing.

## 4. Lower the hurdles
- Start with the thinnest end-to-end slice (tracer bullet), in-memory or SQLite before a "real" database if that gets a demo sooner.
- Pick the first task where results are visible (a screen) or testable (a unit test) — progress you can see keeps you going.
- When stuck > 1 hour: reproduce in the smallest example, search the issue tracker, read the official docs/examples, then ask an agent with the exact error and versions. Split planning and execution into separate agent sessions; break work into small, verifiable tasks.
- Give the agent tools to check itself (tests, lint, a screenshot command) and note them in AGENTS.md.
