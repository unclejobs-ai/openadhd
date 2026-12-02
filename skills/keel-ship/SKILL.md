---
name: keel-ship
description: Finish the last mile so a stranger can install, pay and update — and start the slow external steps early. Use when a product is "almost done", before a first release, when signing, notarization, payments, update feeds, CI, secrets or store reviews are pending, or when entering the ship stage. Not for adding features (frozen in ship).
---

# keel-ship — the last mile is part of the product

Reply in the user's language.

## Start slow things early (during prove, not ship)
Some steps wait on someone else's queue: Apple Developer ID / notarization setup, payment account and tax approval, app store or extension store review, domain and email deliverability. Apply for them while still proving the idea, so they're ready when you are. Tick `keel gate tick externalWaits --evidence "…"`.

## In the ship stage
New features are frozen; only release work. Run `keel check` and `keel gate --stage ship`; fix ❌ before ⚠️.

| Area | Desktop app | Web app |
|---|---|---|
| Trust | Developer ID + notarization; `spctl -a -vv` accepts | public HTTPS domain |
| Pay | payment IDs filled, test purchase, license activation | checkout, idempotent webhooks, refund path |
| Update | public HTTPS update feed | deploy + rollback |
| Quality | CI on every PR: lint, typecheck, related tests; heavy suites on main/nightly | same |
| Secrets | none in the repo (`keel check`, gitleaks) | same |
| Errors & legal | crash/error tracking with consent, privacy notice, terms | same |
| Truth | one app version everywhere, a changelog | same |

## Clean-machine rehearsal
Download → install → open → pay → activate → update, on a machine that has never seen the app. Record it: `keel gate tick cleanInstall --evidence "<date, machine, recording>"`.

Launch blockers we've actually seen: three blank payment IDs, ad-hoc signing, an update URL on a private network, CI switched off for budget, 130 uncommitted changes, four different version labels.
