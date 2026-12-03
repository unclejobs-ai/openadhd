# Sharpen & Verify Reference (`/open-adhd:trace`)

Internalized pre-build deepening and independent verification rules for keeping tracer bullets sharp and bug-free without external plugins.

## 1. Before Coding — Sharpen (`agents/sharpener.md`)
Invoke `agents/sharpener.md` whenever a task is vague, touches >3 files, or feels tempting to expand:
- **Reframe:** State the exact constraint you are removing, not just the feature name.
- **4-Step Deepening:** Close unknowns one question at a time (recommended option first).
- **Primary Source:** Read the actual code or official docs for the exact version in use before designing.
- **External Oracle:** Name the exact test, command, or visual check that proves completion.
- **Experiment vs. Taste:**
  - *Experiment* (reversible, validating an unknown): build the thinnest working slice, skip polish, time-box tightly.
  - *Taste / Craft* (user-facing, high leverage): slow down, inspect typography/states/edge cases carefully.

## 2. After Coding — Independent Verify (`agents/verifier.md`)
Never let the same context that wrote the code grade itself on non-trivial work:
1. Run `agents/verifier.md` in a fresh read-only context.
2. Verify `open-adhd check --json`, diff-vs-bet paths, and real test/command output.
3. Apply **in-your-own-words**: if the builder cannot explain a core change in plain sentences, simplify or revert it before running `open-adhd now done`.

## 3. Adaptive Rescue Triggers
When `open-adhd patterns --json` surfaces any of these signals, switch posture immediately:
- `failure_loop` (3+ identical command failures): stop retrying; open primary docs or build a 10-line minimal repro.
- `marathon_rot` (20+ dirty files or 40+ tool calls without checkpoint): commit or stash cleanly, run `verifier`, start a fresh session.
- `unclosed_now` (open >24h or swapped >=2x): cut the `NOW` in half to a 30-minute deliverable or close it honestly with `open-adhd now not`.
- `demo_drought` (>7d without demo): pause refactoring and ship one ugly, runnable demo today.
