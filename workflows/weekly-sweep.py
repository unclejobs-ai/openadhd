"""open-adhd Code-Mode workflow template: Adaptive Weekly Sweep.

Aggregates 7–14 days of local behavioral telemetry via one `openadhd_codemode` call,
then delegates diagnosis to the isolated `open-adhd-coach` role.
"""
import json

snapshot = call_tool(
    "openadhd_codemode",
    {
        "code": """
const pat = adhd.patterns();
const demos = adhd.logs("demos", 20);
const triage = adhd.logs("triage", 50);
const decisions = adhd.logs("decisions", 20);
const lessons = adhd.logs("lessons", 20);
return {
  stage: adhd.state().stage,
  mode: pat.mode,
  signals: pat.signals,
  rhythm: pat.rhythm,
  recentDemos: demos.slice(-5),
  recentTriage: triage.slice(-10),
  recentDecisions: decisions.slice(-5),
  lessonsCount: lessons.length,
  notnow: adhd.notnow().slice(0, 20),
};
"""
    },
)

report = agent(
    role="open-adhd-coach",
    prompt=(
        "Read agents/coach.md and produce a concise <=25-line Weekly Sweep report "
        "with behavioral signals, bet verdict recommendation, NOT NOW prune list, "
        "lesson-to-guard promotions, and one recommended next NOW.\n\n"
        f"Code-Mode Telemetry Snapshot:\n{json.dumps(snapshot, ensure_ascii=False, indent=2)}"
    ),
)

result = {
    "telemetry": snapshot,
    "sweep_report": report,
}
