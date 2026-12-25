# Release history

# NX Agent Hub v1.9.0 — Chat accuracy and verified company directory

Fixes combined customer fields, extinguisher/refilling enquiry flow, queue-time budget and QR quote/receipt/phone-message synchronization. New Company directory for verified business and branch details, map links, and nearest listed branch calculations using customer-shared pins. See [release guide](CHAT-DIRECTORY.md).

# NX Agent Hub v1.8.0 — Local CRM operations

New CRM area: contact assignments and tags, consent, automated deal intake, pipeline, approved product catalogue, order snapshots, resource booking and conflict prevention, reminder/campaign review queues, exact-match automation and a read-only local MCP bridge. No cloud database needed. See [local CRM guide](CRM-LOCAL.md) for setup, delivery safeguards and limitations.

Upgrade: stop Hub/QR, back up local data, `git pull --ff-only`, `upgrade.cmd`, `start-hub.cmd`.

# NX Agent Hub v1.7.1 — Workspace UI

UI-only update: consolidated the old cascading styles into a single responsive design system. Grouped navigation; real conversation previews and filters; independent inbox scrolling; mobile list/chat navigation; collapsible customer inspector; direct Profile and Notes actions; cleaner diagnostics, tables, forms and focus states. The application remains React/TypeScript with its existing Node backend. No agent, provider, CRM or delivery settings are changed.

Upgrade: stop Hub/QR, back up the database, `git pull --ff-only`, `upgrade.cmd`, `start-hub.cmd`. Keep dry run enabled for testing. See [UI design](UI-DESIGN.md) and [verification](TEST-RESULTS.md).

# NX Agent Hub v1.7 — Guided service and booking assistant

The recommended **Fast hybrid** engine handles narrow, independent actions using the approved catalogue and customer memory, without waiting for a remote model. Complex, ambiguous or unsupported queries still use the configured LLM.

- Sync your website from Knowledge, review imported entries, then approve them. Website sync now retains substantive paragraphs beyond heading cards; contact information is extracted separately. Add verified product / service / FAQ / contact entries manually as needed. Only approved facts are eligible for answers.
- Clear company-overview, catalogue-information and contact questions use approved facts directly. Genuine enquiries and booking requests gather name, service, site area and specific scope, then mark the case for staff review; no booking, payment, quantity availability, price or appointment is confirmed. Existing configurable required fields remain unchanged.
- Labelled rapid messages combine into one turn. An enquiry plus a separate contact question can return one grounded reply. Location fragments are excluded as names. Old suspicious field values are flagged for staff review, not silently erased.
- FreeLLMAPI model ID `auto` remains untouched. Hybrid auto routes allow at least 1,200 output tokens (reasoning and final JSON combined) instead of the former 450 default. When automatic JSON mode gets HTTP 400, try prompt-only once within the same time budget; strict final-response validation remains enforced. Complex provider failures still send nothing and appear as failed/blocked diagnostics. Retry latest failed turns as drafts.
- Inbox has independent scrolling, visible turn state and corrected search alignment. Leads and Reports distinguish test and WhatsApp conversations. Reports include local workflows and persistent summaries, and replay session names remain intact.
- The import remains an HTML crawler (15 same-host public HTTPS pages maximum), not a JavaScript browser renderer. New/changed content requires approval. No guarantee of a response-time SLA from free upstream providers.

Upgrade on Windows: stop Hub/QR, back up the SQLite database, `git pull --ff-only`, `upgrade.cmd`, `start-hub.cmd`. Keep dry run on. In Skills choose **Fast hybrid**; in Settings keep your existing FreeLLMAPI model `auto`. Test a fresh named Lab session with a company question, quotation, name, site and booking request. 

# NX Agent Hub v1.6.1 — UI and interaction fixes

This update applies the console prototype's responsive layout and control guidance to the real React/TypeScript application, not its offline mock data. It retains the existing green Karma Fire theme and backend API.

- Memory, Inbox, and Lab contact lists truncate long names/WhatsApp IDs and retain full identity in the selected profile or tooltip; lists scroll vertically.
- Buttons have consistent sizing, wrap where needed, focus/disabled states and accessible names. Mobile navigation has a dismissible backdrop and Escape support.
- Memory opens the selected or first eligible customer, ignores stale profile fetch results, preserves workflow, profile tabs and export. Playground review controls use the existing review endpoint; empty sends and nonexistent sandbox inbox links are disabled.
- Admin token reveal is local to the login input; credentials, model configuration, data and delivery settings are not changed.
- Desktop and mobile layout checks are included in `test/ui-smoke.py`. To run locally after building, install Python Playwright and its Chromium browser (`python -m playwright install chromium`), then run `python test/ui-smoke.py`. It uses temporary storage and a mocked LLM with live sends disabled.

Windows: stop the launcher, back up your database, run `git pull --ff-only`, `upgrade.cmd`, and `start-hub.cmd`. 

# NX Agent Hub v1.6 — final-answer gate and conversation lab

Stop Hub and QR workers, back up the existing SQLite database, then `git pull --ff-only`, `upgrade.cmd`, and `start-hub.cmd`. Existing configuration, model selection and sessions are retained. Keep external delivery disabled during evaluation.

- **Strict business response gate:** one complete final JSON object, exact action/intent enum, clean customer reply, no visible reasoning, no truncation. All model candidates must pass, including single-model mode. Invalid output never enters the inbox as an auto reply or review draft. Logs are sanitized; provider errors remain visible. Existing obsolete unstructured output is redacted from stored history and pending/review items are blocked on startup. Previously delivered messages cannot be recalled. Historical CRM values are not automatically deleted; verify questionable location evidence.
- **FreeLLMAPI:** retain `auto` model and saved URL/key. Skills → Structured response request defaults to automatic JSON mode for `auto` and `auto:...`. If an older gateway rejects response_format, choose Prompt only. Server validation remains mandatory. Provider can still return invalid/truncated content, which is intentionally blocked. Do not assume structured-mode support in every upstream provider.
- **Contextual workflow:** short names and localities after the matching actual question can fill the corresponding field. Ambiguous questions are not captured as names. Actual prior question is included in the bounded model context. Existing 18s turn budget is respected; no 65% artificial timeout allocation or sub-six-second retry.
- **Conversation Lab:** create new isolated sessions, choose an existing business conversation, preview up to 100 original inbound messages and replay individually after editing. No automatic original transcript transmission, no real WhatsApp sends, no mutation of the original contact. Evaluate simulated replies as Pass / Needs improvement / Fail, enter expected responses and notes, export evaluations. This is an evaluation dataset, not automatic fine-tuning.
- **Quality analytics:** filter by channel and time, see valid/local/failed/blocked attempts, served model median and p95, human lab evaluations and recent diagnostics. Counts are attempts, not unique customer turns.
- See [root cause analysis](ANALYSIS-v1.6.md) and [test results](TEST-RESULTS.md).

# NX Agent Hub v1.5 — hybrid low-latency customer automation

Stop the launcher, `git pull --ff-only`, `upgrade.cmd`, `start-hub.cmd`. Existing environment, DB and QR session remain unchanged. The new default reply engine is **Fast hybrid**. Configure in Skills → Model routing. Existing saved model/debounce/timeout/retry settings are retained, but the hybrid generation budget caps waiting (18 seconds by default). Set LLM-first to restore previous behavior.

- Local rules for simple greeting, acknowledgement, straightforward product/service enquiry, explicit labelled customer name/site fields and safety/handover. No model call for these routes. More complex questions use a bounded LLM prompt and output limit. Failed model requests remain silent.
- Staggered backup (1.8s delay) or parallel model race (same provider key/URL); choose explicit model IDs and benchmark saved models before enabling. Model benchmark uses synthetic data only, may consume API credits.
- Playground queues asynchronously; rapid input joins one turn. Cloud API persists accepted message ID and signed delivery/read/failure callbacks; QR adapter remains a POC. Live send is not enabled by this upgrade.
- New latency metrics: successful model p50/p95, inbound-to-generated p95 and local workflow counts. See [architecture and research](ARCHITECTURE-v1.5.md) for sources, detailed design and targets.
- Live provider latency, browser appearance and actual Cloud API account still require verification; all tests use fixtures and no actual customer messages.

# NX Agent Hub v1.4 — Reliable conversational agent

**Windows update:** stop the running launcher, run `git pull --ff-only`, `upgrade.cmd`, then `start-hub.cmd`. Preserve your existing .env, SQLite database and QR session. Keep live delivery paused while testing.

## Skills, routing and customer turns
- **Skills:** edit or add customer qualification, same-language conversational style, knowledge grounding, memory and handover instructions. The default asks for the customer's name early in a genuine enquiry, without blocking direct questions or repeating known fields. The Memory workflow controls required/custom data fields.
- **Skills → Model routing:** single model by default; select Parallel and enter one or two exact additional chat model IDs from the same configured provider. The first valid structured business response wins; other requests are aborted where possible. This is not a quality vote or guaranteed faster response. Up to three requests per attempt may incur charges or rate limits; choose explicit fast non-reasoning models. Default timeout: 35 s; one automatic retry with backoff for transient errors; no automatic reply on exhausted failures. Authentication and configuration failures do not automatically retry. A manually retried failed batch becomes a review draft.
- Incoming rapid messages are combined after a configurable quiet window (default 1800 ms), preserving individual messages in SQLite. Up to three contacts can run concurrently, with only one active turn per contact. New messages supersede unfinished generation and obsolete pending AI drafts. Already claimed/sent messages cannot be recalled. Unsupported media and reactions are skipped; emergency/opt-out/handover rules and verified office lookup are deterministic safeguards.
- Inbox shows individual message bubbles, grouped-turn markers, retry state, provider diagnostics and a right-side CRM profile with collected fields, memory summary, stage, next action and access to staff notes/history. Reports continue to export memory and enquiry data.
- **Knowledge → Import public website URL:** crawl up to 15 same-domain public HTTPS pages; extract text, service cards, contact links and address candidates from HTML. Review each imported item before approval. Requests block private/reserved IPv4 destinations and pin the public DNS address. Crawling does not render JavaScript-only websites, capture screenshots, or bypass login. The default Karma website is checked daily; custom URLs are imported on demand. For an independently verified contact address, add an approved Company record titled **Office address**. Conflicting approved address candidates cause the assistant to say it cannot verify the address, rather than infer it from customer locations.
- Keep existing data backed up, use a dedicated test account and trusted LLM provider. No AI request is sent to an additional model unless parallel mode is enabled.

# NX Agent Hub v1.3 — Customer memory and enquiry workflow

Upgrade an existing clone: stop the running launcher, run `git pull --ff-only`, `upgrade.cmd`, then `start-hub.cmd`. Existing SQLite data, .env, and WhatsApp session remain in place.

## Customer memory

Open **Memory** or **Inbox → Memory** on a business customer:
- Profile: individually persisted data, cumulative model summary, language, next action and enquiry-readiness indicator.
- Notes: add/edit/delete internal notes. Private by default. Share a note with the configured LLM only with explicit authorization. Do not store credentials/payment/identity documents. Shared notes may already have been transmitted when later withdrawn; they cannot be recalled from downstream providers or delivered conversations.
- History: browse all saved messages for this customer, loading older pages as needed. Profile JSON export contains currently loaded history, with a flag when history is partial.
- Audit: view the latest 100 field/note changes. Exact captured fields show provenance, evidence message ID and excerpt. Staff corrections can be locked (default) against future model updates.
- Configure workflow: add custom fields, edit descriptions, required/optional status, order and enabled status. Disabled fields retain records but are excluded from future prompt field definitions and readiness.
- Enquiry stage: new → collecting requirements → ready for team review, or human handover/closed. Readiness is derived from the configured required fields, lead status and contact takeover mode; it never books appointments or closes a sale.

For each ordinary customer message, the LLM receives the same contact's bounded recent history, relevant older matches, persistent fields, cumulative summary, explicit shared notes and missing-field instructions, alongside approved company knowledge. Customer details require exact substring evidence in up to 500 earlier inbound messages; this is not semantic verification, and staff should verify facts. Older failed-message retries cannot overwrite newer verified values or a newer summary. Old CRM lead details are imported lazily and marked legacy. Contacts use their channel + external identifier; separate QR/Cloud/Sandbox identities are not automatically merged. Telegram personal memory remains separate.

Reports include required/collected field counts, memory stage, custom data and persistent summary in CSV/JSON. Full history remains locally stored in SQLite. The LLM provider receives bounded context, not unlimited historical data. Choose a trusted provider and appropriate data retention/consent practices.

No production account was messaged during tests; 35 automated checks passed with a synthetic LLM. Real user-provider/QR and browser UI verification still need local testing.

---

# NX Agent Hub v1.2 — LLM-first conversation intelligence

**Upgrade from v1.1:** Stop the running launcher, then run `git pull --ff-only`, `upgrade.cmd`, and `start-hub.cmd`. Your database, .env, catalogue and QR session remain in place. Keep live delivery paused while verifying the provider.

- Every meaningful text message, including the first greeting, uses the saved OpenAI-compatible LLM. Emoji-only reactions and unsupported attachments are skipped; safety and explicit human-handover messages use clear deterministic rules. The model classifies messages and can intentionally ignore unrelated chats and acknowledgements.
- No silent repeated generic fallback. A missing or failing provider marks the inbound message AI failed and records a sanitized diagnostic (401, 404, 429, timeout, invalid/empty response, connection or key decryption issue). No customer reply is sent for a failed LLM attempt.
- Settings → Save provider → Test saved provider. The configured base URL may be a base such as http://127.0.0.1:31415/v1 or a full /chat/completions URL. Load saved provider models reads an optional /models endpoint; if not supported, enter the exact model ID from your provider. Success shows actual returned model ID and latency. API keys and raw provider error bodies are not logged.
- Inbox shows model, intent, latency, token usage if supplied and reply origin. Old v1.1 messages are marked legacy/unverified. Retry AI as draft queues a failed inbound message without auto-sending old replies; approve it manually if appropriate. Non-JSON model output is also held for review. Unsupported media is not analyzed.
- Reports: per-conversation model summaries and next actions, captured lead fields, counts, failed calls, intent/language, model latency and token usage, local CSV and JSON export. AI summaries are suggestions requiring verification; exact extracted customer details are evidence-checked against inbound text. Use exports only for authorized business operations.
- The external LLM receives bounded customer conversation context and approved business knowledge. Use a trusted provider and appropriate customer privacy/retention controls. Existing legacy messages are not retroactively reanalyzed.

Verify with a dedicated test account or Playground, then enable live QR when satisfied. Do not upload credentials or actual customer message logs.

---

# NX Agent Hub v1.1 — WhatsApp Service Automation

Karma Fire Protection LLP customer support and CRM. The QR adapter now supports both private number and LID identifiers, reports its actual connection status, and responds automatically when the operator enables live delivery and Automatic reply mode. The local database and QR session from v1.0 are preserved by in-place upgrades.

## Windows: existing v1.0 installation

1. Stop both old CMD processes with Ctrl+C. Back up your existing project, including `.env`, `data/` and `qr/.session/` privately. These contain confidential configuration, conversation records and WhatsApp session credentials.
2. If your old installation was extracted from ZIP rather than Git, clone the repository to a NEW folder:
   ```cmd
   git clone https://github.com/ns-matrix/whatsapp-Agent.git
   cd whatsapp-Agent
   ```
   Copy the old `.env` and the entire `data/` and `qr/.session/` folders into this directory (same relative paths). If you already cloned this repository, stop the running app and run `git pull --ff-only` instead. Never upload these private files.
3. Run `upgrade.cmd`, then install the QR dependencies in `qr/` if they are not already installed:
   ```cmd
   cd qr
   npm install
   cd ..
   start-hub.cmd
   ```
   The launcher runs the backend and QR worker in one console. Keep it open. Optional `install-autostart.cmd` creates a Windows Startup shortcut after a local confirmation; it runs after sign-in, not as a background service.
4. Sign in at http://127.0.0.1:3035 using your existing ADMIN_TOKEN. Start with live delivery OFF. Existing pairing should persist if copied correctly; if prompted, scan with a dedicated authorized test account.
5. Settings: save provider base URL/model/API key and test it; choose Automatic reply when ready. Knowledge: sync website, inspect retrieved content, approve only verified entries. The website sync starts automatically if stale and checks hourly, refreshing after 24 hours; changed content is unapproved.
6. Knowledge → Add knowledge: save/edit/delete local service, product, FAQ, policy or company entries; title, keywords, description and approval flag. Export JSON backs up catalogue data; new data is retrieved as context, not used to train the model.
7. Test via Playground, or send a message from a separate dedicated test account. Overview shows adapter READY only when the worker reports a heartbeat. Enable live QR in Overview only when ready. The switch is persisted independently of global LIVE_SEND and only affects QR. No restart needed; Pause live stops new claims (an in-flight send may finish).
8. Lead capture stores service interest, site area, company/building, stated name, quantity, requirements and preferred time. The model may propose fields only from customer text; the server checks evidence, and staff can edit in Leads. Keep data collection minimal, obtain consent for follow-up, and comply with your privacy obligations. AI will identify itself as an assistant, mirror the customer's language and ask relevant follow-ups.

The current website retrieval extracted six core service cards and additional public company/workflow information from the homepage. It extracts static public markup, not arbitrary JavaScript navigation or private backend data. No products or prices are pre-invented; add approved facts yourself.

## Update later

```cmd
cd /d C:\path\to\whatsapp-Agent
git pull --ff-only
upgrade.cmd
start-hub.cmd
```

Do not run two instances. Do not commit secrets, SQLite files, WhatsApp sessions, node_modules or generated builds. The QR adapter is unofficial and only suitable for controlled testing; use official Cloud API for production. Actual customer messages were not sent in automated verification. Review all outputs before live deployment.

---

