# Foundations — settle these before (or while) writing the first feature

Cheap to set now, expensive to retrofit. Each takes minutes to an hour.

## Product foundations (from /open-adhd:aim)
- [ ] North star sentence + 3 non-goals (`open-adhd status`)
- [ ] First channel hypothesis and the customer journey table
- [ ] Price hypothesis (who pays, when, roughly how much) — one line, revisit later
- [ ] Name check: domain, app store / package name, social handle available

## Repo foundations
- [ ] One repo, one deploy. Folders by feature, not by file type.
- [ ] `AGENTS.md` (and `CLAUDE.md` → `@AGENTS.md`): how to run, test, check; what not to touch. Keep it short; grow it only from real agent mistakes (`open-adhd lesson`).
- [ ] **Verify commands the agent can run:** `test`, `typecheck`, `lint`, and for UI a screenshot script. An agent that can check itself fixes its own mistakes.
- [ ] CI-lite from day one: on each PR run lint + typecheck + tests related to changed files. Heavy suites on main or nightly.
- [ ] `.env.example` with names only; secrets in the host's secret store, never in the repo (`open-adhd check` scans).
- [ ] One version number, in one manifest.

## Design foundations (see DESIGN-SYSTEM.md)
- [ ] One token set: color (with dark mode), spacing scale, type scale, radius, shadow, motion durations/curves
- [ ] One component library chosen (e.g. shadcn/ui) and themed by those tokens; no hand-styled one-offs
- [ ] 2–3 reference products named for the look and the flows ("feels like Linear's sidebar, Stripe's checkout")

## Data and ops foundations (see BACKEND-INFRA.md)
- [ ] Managed database with automatic backups — and one restore actually tested
- [ ] Error tracking wired from the first deploy
- [ ] Analytics: write the 5–8 events of the customer journey (signed up, first aha, came back, paid, invited) before instrumenting anything else
- [ ] Separate dev / preview / production environments

## Apply early (they take days to weeks)
- [ ] Developer ID / notarization (desktop), store developer accounts (mobile, extensions)
- [ ] Payment provider account and tax/payout approval
- [ ] Domain + email sending (SPF/DKIM) if you send mail
