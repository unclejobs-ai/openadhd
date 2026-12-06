# open-adhd Design (`v0.5.0`)

One zero-dependency ESM core (entry `core/openadhd.mjs` re-exporting `state` · `work` · `check` · `compass` · `commands` · `scope` · `heavy` · `policy` · `hooks` · `cli`, plus `core/guard.mjs` and `core/shell.mjs` (shell command guard), `core/patterns.mjs`, `core/i18n.mjs`, `core/openadhd-mcp.mjs`, Node >= 20, MIT) shared by the CLI, local Code-Mode MCP server, and **6 coding-agent harnesses** (Antigravity, Claude Code, Codex, OpenCode V2/V1, Pi, Oh My Pi). Tool guards fail open on internal errors, except the shell guard, which blocks a command it cannot read (an unclosed quote or substitution, or an error while reading it); CLI, MCP, and installer operations can report failures. OpenAdhd itself makes no network requests. Project state lives in `.openadhd/`; `open-adhd lesson` also updates `AGENTS.md`, `heavy run` uses `~/.openadhd/heavy.lock.d`, and `install.mjs --apply` writes adapter files and links.

## 4-Layer Architecture

1. **Layer 1 — Always-On Contract & Adaptive Compass:**
   - Thin `adapters/antigravity/rules/AGENTS.md` (<=20 lines, KV-cache stable).
   - `compass(root)` prints 3 factual lines + at most 1 adaptive pattern line when triggered; Claude/Codex and Antigravity hooks inject it on session start and re-inject on later prompt events only when `compassHash(root)` (`state.json` and `now.jsonl` mtimes/sizes + active pattern IDs) changes.
2. **Layer 2 — Isolated Role Subagents (`agents/*.md`):**
   - `agents/sharpener.md`: Pre-build reframing, 4-step deepening, primary source + external oracle requirement, and Experiment-vs-Taste split.
   - `agents/verifier.md`: Stateless read-only Goldfish verifier auditing diff-vs-bet scope, `open-adhd check`, and objective command/test evidence (worker never grades itself).
   - `agents/coach.md`: Behavioral pattern diagnosis, weekly sweep pruning, and graduating repeated lessons into deterministic guards.
3. **Layer 3 — Own Code-Mode MCP (`core/openadhd-mcp.mjs`), 7 `agentskills.io` Skills, & Workflows:**
   - **Code-Mode MCP:** Zero-dep stdio JSON-RPC 2.0 (`2025-03-26`) exposing exactly **3 tools** (`openadhd_state`, `openadhd_act`, `openadhd_codemode`) and **4 resources** (`open-adhd://compass`, `open-adhd://patterns`, `open-adhd://state`, `open-adhd://notnow`).
   - **Sandbox Security (`openadhd_codemode`):** Only a primitive JSON string crosses into `vm.createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false } })`. All `adhd.*` helpers are constructed inside the guest realm so no host objects/functions/prototypes are handed to the guest. Node documents `node:vm` as not a security mechanism; treat the sandbox as read-only convenience for the agent's own queries, not as isolation for untrusted code. Execution is capped at `<=2000ms` and output at `8192` bytes.
   - **7 Skills (`skills/*/SKILL.md`):** 6-key `agentskills.io` frontmatter (`name`, `description`, `license`, `compatibility`, `allowed-tools`, `metadata`), `<=120` lines each, progressive `references/`, MCP-first with CLI `--json` fallback; `scripts/validate-skills.mjs` checks allowed and required frontmatter keys in CI.
   - **Workflow Templates (`workflows/*.py`):** Reference `/run-workflow` pipelines (`tracer-cycle.py`, `weekly-sweep.py`).
4. **Layer 4 — Cross-Harness Deterministic Hooks:**
   - **Antigravity (`adapters/antigravity/`):** Native plugin root (`plugin.json`, `hooks.json`, `mcp_config.json`, `rules/AGENTS.md`, `skills/`). `hookResponseAgy` speaks camelCase protojson (`SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `Stop`). Because AGY `PostToolUse` only supports `overwriteResult` and `Stop` only supports `decision: "continue"`, soft warnings and stop reminders queue into `.openadhd/runtime/pending_nudge.json` and surface cleanly on the next `PreInvocation` without overwriting stdout or burning extra turns.
   - **Claude Code:** `.claude-plugin/plugin.json`, `hooks/hooks.json`, `.mcp.json`.
   - **Codex:** `adapters/codex/hooks.json` merged into `~/.codex/hooks.json` when `~/.codex/` exists, backing up an existing `hooks.json` with a timestamp first.
   - **OpenCode:** `adapters/opencode/openadhd.js` dual V2 (`setup`) + V1 (`server`) plugin with `recordToolResult` failure-loop capture.
   - **Pi / Oh My Pi:** `adapters/pi/openadhd.ts` extension (`tool_call` + `before_agent_start`).

## Harness Feature Matrix

| Harness | Discovery | Skills | Local MCP | Hooks / Guards | Adaptive Patterns |
|---|---|---|---|---|---|
| **Antigravity (`agy`)** | `~/.gemini/config/plugins/openadhd/` | 7 (`skills/`) | `mcp_config.json` (3 tools) | `hooks.json` (`--format agy`) | Compass + `PreInvocation` nudge queue |
| **Claude Code** | `.claude-plugin/plugin.json` | 7 (`skills/`) | `.mcp.json` (3 tools) | `hooks/hooks.json` | Compass + `PostToolUse` failure loop |
| **Codex** | `~/.agents/skills/` + `~/.codex/hooks.json` | 7 | `open-adhd-mcp` bin | `adapters/codex/hooks.json` | Compass + `PostToolUse` failure loop |
| **OpenCode** | `~/.agents/skills/` + `~/.config/opencode/plugins/` | 7 | `open-adhd-mcp` bin | `adapters/opencode/openadhd.js` | Compass + `execute.after` failure loop |
| **Pi / Oh My Pi** | `~/.agents/skills/` + `~/.pi\|.omp/agent/extensions/` | 7 | `open-adhd-mcp` bin | `adapters/pi/openadhd.ts` | Compass |

## State Layout (`.openadhd/`)

- Tracked in git: `state.json`, `notnow.md`, `decisions.jsonl`, `lessons.jsonl`, `demos.jsonl`, `triage.jsonl`, `now.jsonl`, `refs.md`.
- Gitignored (`runtime/`): `events.jsonl`, `session.json`, `warned.json`, `compass.seen`, `pending_nudge.json`, `off` (human-only kill switch).
- Machine lock: `~/.openadhd/heavy.lock.d/run-<id>/owner.json` (published by an atomic rename and released when the command exits only if the lock still holds nothing but that job's record; a valid record whose process is certainly gone, or an empty lock after a 5-second grace, is recovered; a record that is not exactly what `heavy run` writes (a missing, unknown or mistyped field, or a start time not in the fixed `ps` format or out of range), a link (also `~/.openadhd`), a leftover `.owner.tmp`, or any entry open-adhd did not write, as found when the lock is inspected, keeps the lock held and is never removed; links found at inspection are never followed, and an entry replaced concurrently after inspection is out of scope; recovery removes only `owner.json`, never `.owner.tmp`; a live pid is never reaped when its start time cannot be compared; the pre-tool check blocks a heavy command whose lock state is not settled within 3.5 seconds, and the PreToolUse hook denies a shell call whose check has not finished 4 seconds after the hook started).

## Security & Invariants

1. **Zero npm runtime dependencies** (`Node >= 20` built-ins only).
2. **100% offline** (no network requests, no telemetry).
3. **Skill cap <= 7** enforced by `scripts/validate-skills.mjs`.
4. **Irreversible command guard:** Blocks `rm -rf`, `find -delete`, `xargs rm`, force push (without `--force-with-lease`), remote branch delete, `git reset --hard`, `git clean -f`, `git branch -D`, DB drops, `dd of=/dev/`, and `terraform/tofu/pulumi destroy` unless the command is re-run with a confirmation comment naming the target; root, `$HOME`, outside-project, and unexpanded variables are refused even with a confirmation. The original text check runs first and its block always stands: this version never lifts an original block, so its false blocks (a destructive phrase or the kill switch mentioned in a search pattern, a commit message or `echo` text) stay; lifting them is future work. New detections follow common wrappers (`sudo`, `timeout`, `env`, `xargs`, `find -exec`), `sh -c`/`eval` strings, text piped into a shell, quoting such as `$'..'`, `cd` before a relative delete, and `~user`, through the options and forms they know. Targets are checked as written and as the kernel resolves them through the symlinks that exist when the command is read (each `..` after the link is resolved), against every directory a preceding `cd` could leave the shell in. A few forms the guard cannot settle are blocked (`sudo -h` followed by another word or under `xargs` (unless a single `xargs` in a recognized `-I` replacement-only form replaces a string elsewhere)/`parallel`/`find -exec`, a BSD `find -f<path>` start path in the option word, an abbreviated `git push`/`git clean` value option, `sh -n` switched back on, character-code escapes piped into a shell that can run them, a top-level interpreter with no code, script, or provided input, `<<` inside `(( ))` unless the guard knows the shell is bash or zsh); a `git --output`/`git archive -o` file given as a variable is checked only as written. A `PowerShell` tool call gets the original text check only. A marker confirms only the command it ends, on its own line, and only targets the guard can name (not `find -exec` operands other than `{}`, variables, or globs); where the guard names no target (`git clean -f`, infra destroy, DB drops) any marker text of three or more characters is accepted. Single-file deletes without a recursive option are not checked. Deletes done by scripts or programs are not caught, and the confirmation is written by the agent — a speed bump, not a security boundary (see README, Known limits).
5. **Kill switch meant for humans:** When enabled, the guard checks command text for `.openadhd/off` or `OPENADHD_OFF=1` (also a mention that is only read or prose, such as a `grep` pattern or a commit message) and blocks recognized writes to paths ending in `/.openadhd/off`, including `~/.openadhd/off`.
6. **AGENTS.md lesson cap:** `open-adhd lesson` appends every entry to `.openadhd/lessons.jsonl` and keeps only the latest 15 lines in the `AGENTS.md` managed block.
