"""open-adhd workflow template: Sharpen -> Build -> Independent Verify.

Designed for Antigravity `/run-workflow` (or adaptable to any Python orchestrator).
Separates roles cleanly so the builder never grades its own work.

Args:
  task (str): Short description of the requested feature or fix.
  oracle (str): Objective command to verify completion (e.g. "npm test").
"""
import json

task = args.get("task", "").strip()
oracle = args.get("oracle", "npm test").strip()
if not task:
    raise ValueError("Provide args.task (what tracer slice to build)")

# Stage 1: Load ground truth + patterns in one call
state = call_tool("openadhd_state", {"includePatterns": True})

# Stage 2: Isolated pre-build contract (read-only)
sharpened = agent(
    role="contract-writer",
    prompt=(
        "Read skills/focus/references/sharpen-and-verify.md (section: Sharpen before coding) and follow it.\n"
        f"Current state:\n{json.dumps(state, ensure_ascii=False)}\n\n"
        f"Requested task: {task}\n"
        f"Proposed oracle: {oracle}\n"
        "Output the <=12-line Bet/NOW contract (NOW, mode: experiment|taste, paths, primary source, oracle, kill criteria, out-of-scope)."
    ),
)

# Stage 3: Implementation (thin tracer slice only)
built = agent(
    role="tracer-builder",
    prompt=(
        "Implement ONLY the thinnest slice defined in the sharpened contract below. "
        "Do not expand scope beyond the listed paths.\n\n"
        f"{sharpened}\n"
    ),
)

# Stage 4: Stateless Read-Only Verifier (Goldfish — fresh context, no builder rationale)
verdict = agent(
    role="open-adhd-verifier",
    prompt=(
        "Read agents/verifier.md and run an independent PASS/FAIL audit.\n"
        f"Contract:\n{sharpened}\n\n"
        f"Required oracle command: {oracle}\n"
        "Compare the diff with the thread (open-adhd now --json), run open-adhd check --json, and run the exact oracle command."
    ),
)

result = {
    "contract": sharpened,
    "build_summary": built,
    "verifier_verdict": verdict,
}
