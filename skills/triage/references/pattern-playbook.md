# Adaptive Pattern Playbook (`/open-adhd:triage`)

How `/open-adhd:triage` and `agents/coach.md` respond when `open-adhd patterns --json` detects recurring builder friction.

| Signal | What It Means | Recommended Response |
|---|---|---|
| `pull_storm` | >=3 pulls or tool installs in 24h | Stop evaluating tools individually; park all incoming pulls directly to `NOT NOW` and lock onto current `NOW` for 25 minutes. |
| `scope_drift` | >=3 out-of-bet paths edited | Decide explicitly: either revert the detour, or record `open-adhd decide` and queue a new bet with `open-adhd bet add --paths` (active bet paths are not edited in place). |
| `unclosed_now` | NOW open >=24h or overwritten >=2x in 24h | The current `NOW` is too big or unclear. Run `open-adhd now not`, then cut the next `NOW` to a 30-minute slice. |
| `failure_loop` | >=3 consecutive failures on same command signature in 30m | Break trial-and-error immediately. Read primary docs, isolate a minimal repro, or run `agents/sharpener.md`. |
| `marathon_rot` | >=20 dirty files or >=40 tool calls without commit | Context rot is building. Commit a checkpoint, run `agents/verifier.md`, and rotate to a fresh session. |
| `demo_drought` | >7 days without `open-adhd demo` in `prove`/`ship` | Invisible progress drains momentum. Demo one small working slice today. |
| `notnow_graveyard` | >15 parked items in `notnow.md` | Run `agents/coach.md` for a 15-minute prune: promote at most 1, delete stale items ruthlessly. |

## Turning Patterns into Guards
Whenever the same mistake or pull pattern shows up twice:
1. Record a rule via `open-adhd lesson "<mistake>" --rule "<guard>"`.
2. If a script, test, or hook can enforce it deterministically, graduate the rule out of prose into code.
