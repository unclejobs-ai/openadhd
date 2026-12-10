# Signals and the usual response

`open-adhd patterns --json` lists what the local logs show. Each response ends with a visible change in the thread or the parked list.

| Signal | What it means | Usual response |
|---|---|---|
| `pull_storm` | 3 or more pulls or tool installs in 24 hours | Stop weighing tools one by one: park all the new ones (`open-adhd park`) and stay on the thread for 25 minutes. |
| `failure_loop` | 3 or more failures of the same command in a row, the latest within 30 minutes | Read the full error or the primary docs, or build a minimal repro. Do not retry unchanged. |
| `unclosed_now` | The thread has been open for 24 hours or more, or was replaced twice in a day | Close it honestly (`open-adhd not`), then pick a next thread that fits in 30 minutes. |

When the same signal or mistake shows up twice, record a rule with `open-adhd lesson`. If a script, test or hook can enforce it, move it out of prose into code.
