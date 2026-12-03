---
name: deliver
description: Finish the last mile so a stranger can install, pay, and update — signing, notarization, payments, public update feed, CI, secrets, error tracking, privacy, consistent versioning — and rehearse on a clean machine. Use when a product is "almost done", before a first release, or when entering the ship stage. Step 5 of the open-adhd workflow. New features are frozen here.
license: MIT
compatibility: "Requires Node >= 20 and open-adhd CLI or open-adhd-mcp"
allowed-tools: "openadhd_state openadhd_act openadhd_codemode"
metadata:
  version: "0.5.0"
  stage: "ship"
  companion-agent: "agents/verifier.md"
---

# /open-adhd:deliver — the last mile is part of the product

## 0. Load Live State & Audit
Call `openadhd_state(includeCheck=true, includePatterns=true)` (fallback: `open-adhd check --json && open-adhd gate --stage ship --json`). Fix every `fail` item before `warn` items. In the `ship` stage, new files outside the active bet are blocked by feature freeze.

## 1. Last-Mile Checklist
| Area | Desktop App | Web App |
|---|---|---|
| Trust | Developer ID + notarization (`spctl -a -vv` passes) | Public HTTPS domain |
| Pay | Payment IDs filled, test purchase, license activation | Checkout, idempotent webhooks, refund path |
| Update | Public HTTPS update feed | Deploy + verified rollback |
| Quality | Fast PR CI (lint, typecheck, related tests); heavy suites on main/nightly | Same |
| Secrets | Zero tokens in repo (`open-adhd check` + gitleaks) | Same |
| Errors & Legal | Crash/error tracking with consent, privacy notice, terms | Same |
| Truth | One consistent version everywhere + changelog | Same |

## 2. Independent Verification & Clean-Machine Rehearsal
1. Run the `open-adhd-verifier` agent (`agents/verifier.md`) in a fresh read-only context to audit diff-vs-bet scope, `open-adhd check`, and objective build/test outputs.
2. Rehearse **download -> install -> open -> pay -> activate -> update** on a clean machine that has never seen the app.
3. Record evidence: `open-adhd gate tick cleanInstall --evidence "<date, machine, recording>"` and `signedOrHttps`.

## 3. Guards Active During Delivery
Irreversible commands (`rm -rf`, force push, `git reset --hard`, DB drops, infra destroy) are blocked until the exact target is shown and re-run with `# open-adhd:confirmed <target>`. Deleting `/`, home, or outside-project paths can never be confirmed by an agent. Only a human can flip the kill switch.

## Always
- Reply in the user's language, plain words; one question at a time with a recommended default.
- Back claims with evidence (file, command, link, person); read official docs for the version in use; say "unknown" when unverified.
- Turn recurring agent mistakes into guards: `open-adhd lesson "<mistake>" --rule "<rule>"`.
