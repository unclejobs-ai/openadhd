# Signals and the usual response

`open-adhd patterns --json` lists what the local logs show. Each response ends with a visible change in the thread or the parked list.

| Signal | What it means | Usual response |
|---|---|---|
| `pull_storm` | 3 or more pulls or tool installs in 24 hours | Stop weighing tools one by one: park all the new ones (`open-adhd park`) and stay on the thread for 25 minutes. |
| `failure_loop` | 3 or more failures of the same command in a row, the latest within 30 minutes | Read the full error or the primary docs, or build a minimal repro. Do not retry unchanged. |
| `unclosed_now` | The thread has been open for 24 hours or more, or was replaced twice in a day | Close it honestly (`open-adhd not`), then pick a next thread that fits in 30 minutes. |
| `marathon_rot` | 20 or more dirty files, or 40 or more tool calls, without a commit | Commit a checkpoint and continue in a fresh session. |
| `scope_drift` | Scope warnings for 3 or more distinct paths | Revert the detour, or make it the thread with `open-adhd now`. |
| `demo_drought` | More than 7 days without `open-adhd demo` in a build or ship stage | Show one small working slice today and record it. |
| `notnow_graveyard` | More than 15 parked items | Spend 15 minutes on `open-adhd parked`: keep at most one, drop the stale ones with a reason. |

When the same signal or mistake shows up twice, record a rule with `open-adhd lesson`. If a script, test or hook can enforce it, move it out of prose into code.
