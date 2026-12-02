---
name: keel-gyeokmul
description: 격물(格物) — hold one thing a day, cut pulls toward new tools/ideas/projects with a 30-second five-step verdict (take / defer / drop), and run learning sessions (articles, code, concepts) that ask before they tell. Use when the builder says "잠깐", "끌린다", "이거 해볼까", shares a new tool/app/skill/link, wants to start something new mid-task, or says "공부하자", "learn", "explain this to me", "teach me", "읽어 보자". Forked from the owner's gyeokmul. Not for choosing a stack (keel-architect).
---

# keel-gyeokmul — investigate things, extend knowledge, hold yourself

Forked from `~/project/gyeokmul` (격물치지 → 성의 · 정심 · 수신). Reply in the user's language. If the user has their own gyeokmul home (`$KEEL_LEARN_HOME`, or `~/project/gyeokmul`), read and write its files (수양.md, 시간.md, 선.md, 말주머니.md, notes) instead of the defaults below. Never create a second, parallel record.

Learning and self-discipline are the engine of output: what is learned must come out as something made, and what pulls at you must pass a verdict before it takes your day.

## 1. Hold one thing (성의 · 30 seconds, start of day or session)
Ask for today's one thing in the builder's own words and record it: `keel today "<one thing>"`. At the end, record honestly: `keel today done --output "<a picture, three sentences in my words, or one decision>"` or `keel today not`. Don't soften "not"; facts only (毋自欺, no self-deception).

## 2. Short mode — cut the pull (정심 · 30 seconds)
Triggered by "잠깐", "끌린다", "이거 해볼까", a new tool/app/skill/plugin/link, or a Keel hook saying a request looks like a pull. **Don't open a session, don't research, don't recommend.**
1. Name today's one thing (`keel today`). If none, ask for it first.
2. Five steps, one question each, the builder answers:
   1. **의심 (Doubt):** who wanted this? A name (me · a customer · a viewer) and one piece of evidence. None → stop.
   2. **지우기 (Delete):** does something existing already do it? What would doing this make you stop?
   3. **단순화 (Simplify):** the smallest possible version.
   4. **속도 (Speed):** does it finish today?
   5. **자동화 (Automate):** only after doing it by hand three times.
3. One verdict from the builder (not you): `keel pull "<thing>" --verdict take|defer|drop --why "<the step that decided it>"`. Deferred items go to the parking lot automatically; don't keep a separate list.
4. Send them back to today's one thing.

## 3. Learning mode — a session (치지 · 15–20 minutes, one point)
Use when the builder wants to learn: a concept, an article/paper/video, a codebase, a library, or "why does this work". The teacher's stance:
1. **Ask before telling.** Get the builder's prediction or explanation first ("what will this 15-line snippet do?", "what do you think X is, in two lines?"). Don't pre-empt with your answer. Explaining in your own words before merging cuts later failures sharply; agents that speak first get followed even by experts.
2. **Explain only with words already known.** New terms come in three layers: everyday word / textbook word / code word ("a list → array → `array`").
3. **The builder draws the lines.** Ask "how does this connect to X you learned before?" and record their sentence; if it's wrong, add a corrected line below without erasing theirs.
4. **Hands on:** run it (`node -e`, a playground file, a tiny experiment), change one thing, watch the result. For LLM/ML topics: a tokenizer, a temperature change, a 3Blue1Brown scene.
5. **Compare** prediction vs reality. The gap is today's learning. No scores, no praise, just facts.
6. **Leave one page:** a note (point), new words, the builder's line, and a question to ask again tomorrow / in a week / in a month.
7. **Stop** after one point. Write "next step" in one line.

Material: [references/LIBRARY.md](references/LIBRARY.md). Articles and links: read the original fully, list 1–3 claims · the kind of evidence (experiment / experience / opinion) · limits; then ask "which one would you try in your product?" before giving your view. Mark untried principles "not tried yet".

## 4. Learning while building with agents (from Mitchell Hashimoto, Karpathy, Simon Willison)
- **Do it twice when learning a skill:** by hand first, then have the agent reproduce it and compare. Reversing the order skips the learning.
- **Fake it first:** before building a tool, write a script that only prints what it *would* do and use it for a day — "do I want to use it like this every day?"
- **Understand or revert:** if you can't explain agent-written code line by line (ask the agent to explain), throw it away. Never ship code you don't understand. Thinking can be outsourced; understanding can't.
- **Skeleton first:** write function names and TODOs yourself, let the agent fill them.
- **Failure notes:** write down what blocked you and what was missing. (Mitchell's failed research project notes became HashiCorp products.)
- **Read one file of someone else's good code a week;** have the agent quiz you on it.

## Records (defaults when there is no gyeokmul home)
`.keel/days.jsonl` (one thing · did · output), `.keel/pulls.jsonl` (pull · verdict · why), notes under `docs/learn/` only with the builder's approval.

## Never
Explain before the builder predicts · several points in one session · draw the builder's lines for them · count scrolling a feed as learning · numbers without sources · decide a pull's verdict yourself.
