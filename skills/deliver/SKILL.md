---
name: deliver
description: Finish the last mile so a stranger can install, pay and update — signing, notarization, payments, public update feed, CI, secrets, error tracking, privacy, one version — and rehearse on a clean machine. Use when a product is "almost done", before a first release, or when entering the ship stage. Step 5 of the openadhd workflow. New features are frozen here.
---

# /openadhd:deliver — the last mile is part of the product

## Where we are
!`openadhd status 2>/dev/null || echo "openadhd: no state in this repo yet (run openadhd init)"`

(If the line above shows a literal command instead of a status, run `openadhd status` yourself.)

In the ship stage new files outside the active bet are blocked (feature freeze). Only release work.

## 1. Measure
Run `openadhd check` and `openadhd gate --stage ship`. Fix ❌ before ⚠️.

## 2. Checklist
| Area | Desktop app | Web app |
|---|---|---|
| Trust | Developer ID + notarization; `spctl -a -vv` accepts | public HTTPS domain |
| Pay | payment IDs filled, test purchase, license activation | checkout, idempotent webhooks, refund path |
| Update | public HTTPS update feed | deploy + rollback |
| Quality | CI on every PR: lint, typecheck, related tests; heavy suites on main/nightly | same |
| Secrets | none in the repo (`openadhd check`, gitleaks) | same |
| Errors & legal | crash/error tracking with consent, privacy notice, terms | same |
| Truth | one app version everywhere, a changelog | same |

## 3. Clean-machine rehearsal
Download → install → open → pay → activate → update on a machine that has never seen the app. `openadhd gate tick cleanInstall --evidence "<date, machine, recording>"`.

## 4. Guards you'll meet
Irreversible commands (rm -rf, force push, reset --hard, DB drops) are blocked until you show the exact target and re-run with `# openadhd:confirmed <target>`; deleting /, home or outside the project can't be confirmed by an agent. Only a human can turn openadhd off.

Launch blockers we've actually seen: three blank payment IDs, ad-hoc signing, an update URL on a private network, CI off for budget, 130 uncommitted changes, four version labels.

## Always
- Reply in the user's language, in plain words; one question at a time with a recommended default.
- Back claims with evidence (file, command, link, person); read the official docs for the version in use; say "unknown" when unverified.
- When an agent mistake could recur, make a guard: `openadhd lesson "<mistake>" --rule "<rule>"` (harness engineering).
