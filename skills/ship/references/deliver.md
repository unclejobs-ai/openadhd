# Deliver — the last mile is part of the product

Start with `open-adhd check --json`. Fix every `fail` item before the `warn` items.

## Checklist
| Area | Desktop app | Web app |
|---|---|---|
| Trust | Developer ID and notarization (`spctl -a -vv` passes) | Public HTTPS domain |
| Pay | Payment IDs filled, test purchase, licence activation | Checkout, idempotent webhooks, refund path |
| Update | Public HTTPS update feed | Deploy and a verified rollback |
| Quality | Fast PR CI (lint, typecheck, related tests); heavy suites on main or nightly | Same |
| Secrets | Zero tokens in the repo (`open-adhd check` and gitleaks) | Same |
| Errors and legal | Crash and error tracking with consent, privacy notice, terms | Same |
| Truth | One consistent version everywhere, and a changelog | Same |

## Rehearsal
1. For the changes of this release, ask the `open-adhd-verifier` agent for a fresh read-only audit of the diff, `open-adhd check` and the build and test output. Its PASS or FAIL with the commands it ran is the evidence.
2. Rehearse download, install, open, pay, activate, update on a clean machine that has never seen the app. Write down the date, the machine and a recording or screenshot.

## While shipping
- While the stage is `ship`, open-adhd blocks new files outside the active bet. If a new file is release-critical, add it with `open-adhd bet add`; otherwise park the idea (`open-adhd park`).
- Irreversible commands (`rm -rf`, force push, `git reset --hard`, DB drops, infrastructure destroy) are stopped until the exact target is shown and the command is re-run with `# open-adhd:confirmed <target>`. Only a person can switch open-adhd off.
