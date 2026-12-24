# NX Agent Hub v1.3 verification

- TypeScript and Vite production build: PASS.
- Node functional suite: 35 passed, 0 failed (includes parent suites).
- Customer memory custom required fields, message evidence and workflow readiness: PASS.
- Explicit customer information captured before lead creation: PASS.
- Profile isolation between customer IDs; fabricated fields rejected: PASS.
- Staff notes private by default; explicitly shared notes included for correct customer only: PASS.
- Staff locked data protected; changes recorded with provenance: PASS.
- SQLite restart persistence, relevant older message context, paged history: PASS.
- Disabled custom fields retain history; required-field completion recalculates: PASS.
- Report includes custom memory fields and stage: PASS.
- All previous LLM, lead, webhook, catalogue, QR and upgrade tests: PASS.
- No real customer messages sent; mock LLM and synthetic events.
- Browser smoke test not run: Chromium unavailable. Local live LLM/QR and UI verification pending.
