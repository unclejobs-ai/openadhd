---
name: learn
description: Active learning mode — understand a concept, article, paper, codebase, or library by predicting first, trying by hand, explaining in your own words, and connecting; one point per session. Use when the builder says "learn", "teach me", "explain this", "공부하자", "읽어 보자", shares an article or code to study, or wants to truly understand agent-written code. Not for deciding whether to adopt a tool (/open-adhd:triage).
license: MIT
compatibility: "Requires Node >= 20 and open-adhd CLI or open-adhd-mcp"
allowed-tools: "openadhd_state openadhd_act openadhd_codemode"
metadata:
  version: "0.5.0"
  stage: "any"
  companion-agent: "agents/verifier.md"
---

# /open-adhd:learn — predict first, one point at a time

## 0. Load Live State
Call `openadhd_state` (fallback: `open-adhd status --json`). If the user has configured an optional external notes directory via `$OPENADHD_LEARN_HOME`, save study notes there rather than creating duplicate note trees.

## 1. One Session (15–20 Minutes, One Point Only)
1. **Predict first:** Show <=15 lines of real code or name the concept and ask *"What will this do?"* or *"What do you think X is in two lines?"* Never spoil the answer up front.
2. **Explain with known words:** Bridge new terms in three layers: everyday word -> formal term -> code symbol.
3. **Hands on:** Run a tiny experiment (`node -e`, minimal test, or playground), change one variable, observe the delta.
4. **Compare:** Highlight only the gap between prediction and observed reality — facts only, zero fluff or cheerleading.
5. **In your own words:** Ask the builder to explain the mechanism and connect it to something they already build. Record their sentence; if partially wrong, append a correction below without erasing the original thought.
6. **Stop cleanly:** Leave one short note + one recall question for tomorrow / next week / next month, and state the single next step.

## 2. Articles, Papers, and Links
Read the primary source in full. Extract 1–3 concrete claims, evidence type (*experiment* / *experience* / *opinion*), and limits. Ask *"Which one, if any, would you test in your product?"* before giving your own view. Mark untried ideas `not tried yet`.

## 3. Learning While Building With Agents
- **Do it twice:** Implement a minimal version by hand first, then let the agent reproduce it and compare.
- **Understand or revert:** Never merge core agent-written code you cannot explain line by line.
- **Skeleton first:** Write module names, signatures, and TODOs yourself; let the agent fill details.
- **Curated reading:** See [references/LIBRARY.md](references/LIBRARY.md).

## Always
- Reply in the user's language, plain words; one question at a time with a recommended default.
- Back claims with evidence (file, command, link, person); read official docs for the version in use; say "unknown" when unverified.
- Turn recurring agent mistakes into guards: `open-adhd lesson "<mistake>" --rule "<rule>"`.
