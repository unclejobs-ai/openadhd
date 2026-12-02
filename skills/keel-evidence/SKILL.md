---
name: keel-evidence
description: Back every claim with evidence and say "unknown" when you don't know. Use before stating facts about code, users, metrics, libraries, platforms, models or tools; before reporting results to the user; and when ticking a Keel gate.
---

# keel-evidence — claims need receipts too

Reply in the user's language.

## Before you claim
- **Code facts** → cite file:line or the command you ran.
- **Library / platform behavior** → read the official docs for the version in use first (owner canon A30). If one route is blocked (web search off), try another (open the docs page, curl, local docs, package source) before guessing.
- **User facts** → who said it, when, where it is recorded.
- **Numbers** → how measured, when, sample size.

## When you can't verify
Say "unknown" or "추정" explicitly, and say what would verify it. Never present a guess in the same tone as a fact.

## Report shape
1. Result in one line.
2. Evidence list (commands, files, links).
3. Limitations / not verified.

## Gate ticks
`keel gate tick <id> --evidence "<file / link / who+when>"`. If the evidence is weak, say so and don't tick.
