# Stack — boring, borrowed, verifiable

A builder's biggest risk is not a slow stack but an unfinished one. Open only the file you need:

| Need | File |
|---|---|
| What to settle before coding | [FOUNDATIONS.md](FOUNDATIONS.md) |
| Default stack by product type and reference sites | [STACKS.md](STACKS.md) |
| Design tokens and design system | [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) |
| UI and UX flows, states, visual QA | [UIUX.md](UIUX.md) |
| Backend, data, auth, payments, hosting, backups | [BACKEND-INFRA.md](BACKEND-INFRA.md) |

## Reuse before building
Search in this order: an existing product (integrate?), open source and starters, official templates and examples, component libraries, single-purpose libraries. Check licence, last release, issue health, docs and footprint. Log the picks in `.openadhd/refs.md`.

## One-page architecture (`docs/ARCHITECTURE.md`)
One page, approved by the person:
- The core flow in 5 to 7 steps (from the aim) and the screens for that flow only.
- 3 to 6 stored entities and their relations.
- Buy auth, payments, email, hosting and AI APIs; build only the core differentiator.
- Where it runs, how it updates, and how the agent verifies its work: the exact test command, screenshot script or sample inputs.
- One repo, one deploy, modules grouped by feature. Inside a team repository, its own architecture rules take precedence.

## Lower the hurdles
The first task is one whose output can be seen or tested at once (SQLite or in-memory before distributed infrastructure, if it reaches a demo sooner).
