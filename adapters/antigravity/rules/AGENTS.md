# open-adhd — Always-On Contract (Layer 1)

1. Read live workspace state with `openadhd_state` (or `open-adhd status --json`) before proposing scope changes.
2. Hold one `NOW`. Park incoming pulls with `open-adhd park` or settle them via `/open-adhd:focus`.
3. Verify non-trivial changes independently with `agents/verifier.md`, so the builder does not grade its own work.
4. Back every claim with file/command evidence, wrap heavy commands in `open-adhd heavy run -- <cmd>`, and never attempt to disable `open-adhd`.
