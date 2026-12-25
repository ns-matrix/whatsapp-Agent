# NX Agent Hub v1.7.1 verification

- TypeScript/Vite production build: PASS.
- Node functional tests: 63 passed, 0 failed.
- Browser smoke suite extended for inbox filters, inspector toggle, Profile/Notes navigation, mobile list-to-chat flow and viewport overflow checks at 390/768/1024/1440.
- Chromium executable missing in the execution environment; browser smoke/visual verification has not run. No live WhatsApp sends or real model calls.

# NX Agent Hub v1.7 verification

- Production build: PASS. Node functional suite: 63 passed, 0 failed (56 previous + 7 new).
- Seven new synthetic tests cover approved company/service answers, booking intake, name/site disambiguation, combined contact and enquiry, auto-routed JSON compatibility, complete website extraction and lab names.
- No live customer delivery, real provider request or actual website crawl was performed; provider/website/delivery fixtures are synthetic.
- Chromium executable is unavailable in the environment; responsive layout and browser click-through remain unverified.

# NX Agent Hub v1.6.1 verification

- TypeScript and Vite production build: PASS.
- Node functional suite: 56 passed, 0 failed.
- Added optional Playwright checks for long QR aliases, horizontal scroll containment, Memory tabs/workflow/open chat, disabled empty send, narrow viewport and navigation dismissal.
- Browser smoke execution attempted; unavailable Chromium executable prevents running browser assertions. Visual and click-through checks remain unverified.
- No live provider or customer sends were made. No changes to backend message processing or LLM model selection.

# NX Agent Hub v1.6 verification
- TypeScript and Vite production build: PASS.
- Functional suite: 56 checks passed (49 prior and 7 new regression tests).
- Reasoning-only, truncated JSON, copied intent list, invalid ignore and embedded reasoning rejected.
- Sandbox and QR invalid replies never generated; old unsafe drafts quarantined.
- Contextual short customer name and site collection; clarification not mistaken for name.
- FreeLLMAPI auto request retained, JSON mode requested; separate reasoning excluded; served model recorded.
- Fresh lab replay, original conversation isolation, manual evaluation persistence and quality metrics.
- All network provider and WhatsApp requests mocked; no message sent to a real customer. Browser visual verification remains unavailable because Chromium executable is absent.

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

## v1.8.0 local CRM
- Node v24.24.0: 65/65 automated tests passed, including existing regression set and new local CRM functional / read-only MCP discovery tests.
- TypeScript and Vite production build passed (1,583 modules).
- No live sends: CRM tests use in-memory SQLite, synthetic QR IDs, disabled delivery and a network-denying stub. Campaign and booking drafts are idempotent and consent withdrawal rejects unsent drafts.
- Added browser UI smoke steps for CRM catalogue, calendar, campaign and viewport controls. Not executed in this environment: Chromium wrapper exists but its binary is missing; run on a machine with Playwright Chromium installed. No real QR scan or provider call was performed.

## v1.9.0 — Chat and company directory
- Node v24.24.0: 69/69 tests passed, including four new end-to-end or regression tests for the reported typo/refilling sequence, execution budget, verified company directory + QR receipt/quote/phone message handling, and evidence-based repair of old customer records.
- TypeScript/Vite production build passed (1,584 modules). QR worker and server syntax checks passed.
- All new tests used sandbox or synthetic IDs, local SQLite memory databases, dry run and mocked/denied outbound calls. No real WhatsApp messages were sent; actual QR pairing, live receipt events and browser visual rendering were not tested in this environment.
