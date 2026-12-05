# Adaptive Pattern Playbook (`/open-adhd:triage`)

How `/open-adhd:triage` and `agents/coach.md` respond when `open-adhd patterns --json` detects recurring builder friction.

| Signal | What It Means | Recommended Response |
|---|---|---|
| `pull_storm` | >=3 pulls or tool installs in 24h | Stop evaluating tools individually; park all incoming pulls directly to `NOT NOW` and lock onto current `NOW` for 25 minutes. |
| `scope_drift` | Scope warnings logged for at least 3 distinct paths since the active bet started (last 7 days if its start time is unavailable). | Revert the detour, or record the decision with `open-adhd decide` and add a replacement with `open-adhd bet add "<title>" --paths "<paths>"`. The CLI does not edit existing bet paths in place. |
| `unclosed_now` | NOW open >=24h or overwritten >=2x in 24h | If a NOW is still open, close it with `open-adhd now not`. Then choose a next NOW that fits in 30 minutes. |
| `failure_loop` | At least 3 consecutive failures of the same command signature, with the latest in the past 30 minutes. If using the event-log fallback, all counted failures must be in that window. | Break trial-and-error immediately. Read primary docs, isolate a minimal repro, or run `agents/sharpener.md`. |
| `marathon_rot` | >=20 dirty files or >=40 tool calls without commit | Context rot is building. Commit a checkpoint, run `agents/verifier.md`, and rotate to a fresh session. |
| `demo_drought` | >7 days without `open-adhd demo` in `prove`/`ship` | Invisible progress drains momentum. Demo one small working slice today. |
| `notnow_graveyard` | >15 parked items in `notnow.md` | Run `agents/coach.md` for a 15-minute prune: promote at most 1, delete stale items ruthlessly. |

## Turning Patterns into Guards
Whenever the same mistake or pull pattern shows up twice:
1. Record a rule via `open-adhd lesson "<mistake>" --rule "<guard>"`.
2. If a script, test, or hook can enforce it deterministically, graduate the rule out of prose into code.
