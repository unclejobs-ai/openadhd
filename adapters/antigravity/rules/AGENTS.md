# open-adhd — Always-On Contract (Layer 1)

1. Read live workspace state with `openadhd_state` (or `open-adhd status --json`) before proposing scope changes.
2. Hold one `NOW` and at most one active bet. Park incoming pulls with `open-adhd park` or settle them via `/open-adhd:focus`.
3. Prefer `openadhd_codemode` for multi-step local queries/audits over dumping raw logs into context.
4. Separate cognitive roles: sharpen vague tasks with `agents/sharpener.md`; verify non-trivial changes independently with `agents/verifier.md`; diagnose weekly patterns with `agents/coach.md`.
5. Back every claim with file/command evidence, wrap heavy commands in `open-adhd heavy run -- <cmd>`, and never attempt to disable `open-adhd`.
