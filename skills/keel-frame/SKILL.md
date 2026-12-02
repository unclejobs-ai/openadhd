---
name: keel-frame
description: Define who the product is for, what pain it removes and what it promises, in one sentence, plus what it will not do. Use when a project has no north star, when README, PRD and landing describe different users, when a beginner says "I want to build X", or before writing the first line of code.
---

# keel-frame — one person, one pain, one promise

Reply in the user's language. Interview, don't lecture. Ask **one question at a time**, offer 2–4 concrete options with your recommendation first, and write down answers as you go.

## 1. Interview (stop when each answer is specific)
1. **Who** exactly? A person you could name, not a market. ("Solo Mac developers running 3+ coding agents", not "developers".)
2. **When** does the pain happen? The moment, the trigger.
3. **What do they do today** instead? (The real competitor is often a spreadsheet, a habit, or nothing.)
4. **What does it cost them?** Time, money, anxiety, risk.
5. **The promise:** after using this, what is true that wasn't before? Measurable if possible.
6. **Non-goals:** at least 3 things this product will NOT do, especially tempting ones.

## 2. Check consistency against the repo
Read README, PRODUCT/PRD, landing copy, pricing in code. If they describe different users or prices, list the contradictions in a table (file · what it says) and ask which one is true. Source-of-truth problems are the #1 failure we have seen (Crewboard, BlogPen).

## 3. Write it down
```
keel set who "<who>"
keel set pain "<pain>"
keel set promise "<promise>"
keel set north "<For WHO who PAIN, PRODUCT PROMISE.>"
keel set nongoal "<non-goal>"   # repeat ≥3
```
Then propose edits so README / PRODUCT docs say the same sentence (do not edit without approval).

## 4. Gate 0 evidence
Help collect: 5 user conversations or equivalent evidence (posts, reviews, support tickets), and 3 competitors actually tried. Record each with `keel gate tick evidence5 --evidence "..."` only when real.

## Anti-patterns
- A north star with "and" in it (two products).
- "Everyone who…" — pick the narrowest group that would pay first.
- Choosing the target because it's what you already built.
