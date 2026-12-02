<!-- openadhd:lessons:start -->
## openadhd lessons (managed by `openadhd lesson`)
- Wrap heavy builds and full test suites in `openadhd heavy run -- <cmd>` (one heavy job per machine) — 2026-12-02: launching 9 heavy analyses concurrently overloaded the machine
- Verify against official docs or local source code before answering — 2026-12-02: guessed instead of inspecting available local docs when web search failed
- Keep the skill count <= 7 and validate all skills/agents with `npm test` before shipping — 2026-12-03: prevent skill bloat and private config leaks
<!-- openadhd:lessons:end -->
