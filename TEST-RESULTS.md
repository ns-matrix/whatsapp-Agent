# NX Agent Hub v1.5 verification
- TypeScript/Vite production build: PASS.
- Functional suite: 49 checks passed (41 previous and 8 new).
- Hybrid quote and field capture, combined quote/handover, output cap, expired turn silence, staggered backup, async playground and signed Cloud API receipt reconciliation: PASS.
- Prior LLM-first behavior preserved and tested via explicit legacy configuration where required.
- No live provider requests or real customer messages; simulated Graph API and LLM only.
- Actual provider benchmark remains a local step. Browser smoke attempted; Chromium executable missing, so visual verification remains unverified.

# NX Agent Hub v1.4 verification

- TypeScript and Vite production build: PASS.
- Node functional suite: 41 passed, 0 failed.
- Rapid messages are combined into one model call and captured with per-message evidence.
- New inbound messages supersede in-flight answers; separate contacts can process concurrently.
- Transient errors retry with backoff, exhausted attempts produce no reply.
- Parallel model race rejects invalid unstructured contenders.
- Office lookup refuses to infer office from a customer locality.
- Public website HTML fixture extracts an address in unapproved state; local/private URL checks tested.
- Existing v1.0 migration, QR dry-run, human takeover, CRM and memory tests still pass.
- Tests use synthetic LLM responses and website fixtures; no real messages sent. Live provider latency, actual website crawl and visual browser verification are not claimed.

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
