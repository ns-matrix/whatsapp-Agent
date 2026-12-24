# NX Agent Hub v1.2 verification

- TypeScript/Vite production build: PASS.
- Node functional test suite: 27 passed, zero failed (includes parent suites).
- LLM-first initial greeting, returned model identity, provider token usage: PASS with a synthetic provider.
- Missing/failed API calls create visible failure rather than generic reply; 401/429 sanitized diagnostics: PASS.
- Ignored emoji/media and LLM-classified acknowledgement: PASS.
- Explicit retry generates a review draft even in automatic mode; duplicate retry blocked: PASS.
- Structured lead evidence validation and per-contact report: PASS.
- Unstructured provider output reviewed; empty/reasoning-only response rejected: PASS.
- Previous catalogue, QR dry-run, Webhook, SQLite migration and handover tests still pass.
- Live customer messages: zero. Real QR and user's custom model not exercised here.
- Browser UI test supplied; not executed because Chromium was unavailable in the environment. Test locally after setup.
