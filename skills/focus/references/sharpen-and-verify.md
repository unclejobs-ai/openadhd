# Sharpening a vague task, and checking finished work

Used from `/open-adhd:focus` when the thread line is vague, or before closing a thread.

## Sharpen before coding
A task that is vague, touches more than three files, or keeps growing gets one pass before code. Each item has a place to land: the answers go in the thread line (`open-adhd now "<line>"`) or in a short note the person can read.
- **Constraint:** name what is being removed or made possible, not just the feature name.
- **Unknowns:** close them one question at a time, recommended option first.
- **Primary source:** read the actual code, or the official docs for the exact version in use, before designing.
- **Oracle:** name the test, command or visual check that shows it is finished. Without one the task is not ready.
- **Kind of work:** an *experiment* (reversible, tests an unknown) gets the thinnest working slice with no polish and a tight time box; *craft* (user-facing, high leverage) gets slower care with states and edge cases.

## Check before closing
The context that wrote the code should not be the only one to grade it, because it reads its own intent into the result.
1. Run the oracle named above, and `open-adhd check --json`. Wrap a heavy suite in `open-adhd heavy run -- <cmd>`.
2. For core changes without an automated test, ask the `open-adhd-verifier` agent for a fresh read-only audit. Its PASS or FAIL, with the command and what it printed, goes into the `open-adhd done "<artifact>"` line.
3. If the builder cannot explain a core change in plain sentences, simplify or revert it first.
