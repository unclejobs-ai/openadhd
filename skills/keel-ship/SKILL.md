---
name: keel-ship
description: Finish the last mile so a stranger can install, pay and update. Use when a product is "almost done", before a first release, when signing, notarization, payments, update feeds, CI, error tracking or privacy pages are missing, or when entering the Keel ship stage.
---

# keel-ship — the last mile is the product

Reply in the user's language. In the ship stage Keel freezes new features: only release work.

## 1. Measure first
Run `keel check` and `keel gate --stage ship`. Show the table. Fix ❌ before ⚠️.

## 2. The release checklist (desktop / web)
| Area | Desktop app | Web app |
|---|---|---|
| Trust | Developer ID signing + notarization; Gatekeeper accepts (`spctl -a -vv`) | Public HTTPS domain, valid TLS |
| Install | One download link, clean-machine test | Sign-up works on a fresh browser |
| Pay | Payment IDs filled, test purchase, license activation | Checkout, webhook idempotency (canon A29), refund path |
| Update | Public HTTPS update feed (not a private tailnet URL) | Deploy pipeline, rollback |
| Quality | CI on every PR: lint, typecheck, related tests only; heavy suites on main/nightly | same |
| Errors | Crash / error tracking with consent | same |
| Legal | Privacy notice, terms, data deletion | same |
| Truth | One version number in all manifests; changelog | same |

## 3. Clean-machine rehearsal
Download → install → open → pay → activate → update. Record it: `keel gate tick cleanInstall --evidence "<date, machine, recording link>"`.

## Patterns we've seen block launches
Empty payment config (3 blank IDs), ad-hoc signing, update URL on a private network, CI turned off for budget, 130 uncommitted changes, four different version labels. Each is small; together they stop the launch.
