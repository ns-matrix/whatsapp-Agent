<p align="center">
  <img src="assets/nx-agent-hub-banner.webp" alt="NX Agent Hub — AI-powered WhatsApp CRM" width="100%">
</p>
<p align="center">
  <img src="assets/nx-agent-hub-logo.webp" alt="NX Agent Hub pixel-art mascot" width="120">
</p>

# Android / Termux 24/7 deployment (experimental)

Runs the existing Hub and optional QR worker in Debian PRoot on Android, with Node 24, Chromium, local SQLite, persistent pairing and a crash-restarting supervisor. Windows setup remains unchanged.

## Install on phone

1. Install Termux and Termux:Boot from the same trusted distribution (https://f-droid.org/packages/com.termux/ and https://f-droid.org/packages/com.termux.boot/). Open Termux:Boot once. Set Termux and Termux:Boot battery usage to unrestricted and allow vendor auto-start where available.
2. In Termux:

```bash
pkg update
pkg install git
git clone -b feature/android-termux-24x7 https://github.com/ns-matrix/whatsapp-Agent.git
cd whatsapp-Agent
bash android/install.sh
```

3. Edit private configuration with `nano .env` (install nano with pkg if needed). Keep HOST=127.0.0.1, PORT=3035, LIVE_SEND=false. Set QR_ENABLED=true only for an authorized test account. Use a provider reachable from the phone; desktop localhost is not phone localhost. Preserve ADMIN_TOKEN and CONFIG_SECRET.
4. Start and open http://127.0.0.1:3035 in the phone browser. Sign in using the locally generated ADMIN_TOKEN. Configure and test the LLM, review approved knowledge and keep live delivery off during testing. For QR, view logs and scan from a separate device; the QR log contains sensitive pairing information.

```bash
bash android/hub.sh start
bash android/hub.sh status
bash android/hub.sh logs
bash android/hub.sh stop
bash android/hub.sh restart
```

Stop persists across reboot; start clears the stop marker. Ctrl+C exits the log viewer only. Boot startup is installed by the installer. Android may still kill processes, especially on low memory or force-stop; reboot startup may require first unlock. Keep the phone powered, ventilated and connected. The QR worker uses unofficial WhatsApp Web and Chromium without its normal sandbox inside PRoot; this is experimental, not a production security boundary. Official WhatsApp Cloud API is recommended for production and requires a reachable HTTPS webhook. Never expose the admin dashboard publicly.

## Backup and upgrade

Stop the supervisor before backing up .env, data/ and qr/.session/ to private encrypted storage. Never upload them to GitHub. Do not run desktop and phone against the same copied active session concurrently. Prefer fresh QR pairing on Android. To update, stop, git pull --ff-only, rerun android/install.sh, then start. No real phone, live WhatsApp account or reboot test has been performed for this branch. Verify Node, Chromium, dashboard, provider, pairing, test messages, crash recovery, manual stop and reboot on the target device before enabling live replies. Supervisor logs are private under ~/.local/state/nx-agent-hub; hub log rotates on restart above 10 MiB, not continuously.

---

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

## Original setup and API reference

Working local-first WhatsApp customer-support MVP and Telegram text assistant. React + TypeScript, Express, Node.js 24, SQLite, OpenAI-compatible chat completions. No real customer messages are sent by default.

## Quick start (Windows CMD)

1. Extract the ZIP, open CMD in the `nx-agent-hub` folder, install Node.js **24 LTS** (Node 22.13+ also supports the required SQLite API).
2. Run:

```bat
setup.cmd
notepad .env
npm start
```

Copy the generated **ADMIN_TOKEN** from your private local .env into the sign-in screen at **http://127.0.0.1:3035**. Never post the token, API keys, or bot token in chat or GitHub. The setup script generates random admin and encryption secrets if blank and preserves existing values.

Linux/macOS:

```bash
cp .env.example .env
node -e 'const fs=require("fs"),c=require("crypto");let x=fs.readFileSync(".env","utf8");for(const k of ["ADMIN_TOKEN","CONFIG_SECRET"])x=x.replace(new RegExp("^"+k+"=$","m"),k+"="+c.randomBytes(32).toString("hex"));fs.writeFileSync(".env",x)'
npm ci
npm run build
npm start
```

The included `dist/` is an already-built UI; building regenerates it. Use `npm start` to run the Node service, which serves both the dashboard and API. For frontend development run `npm run ui` alongside the backend.

## First test: WhatsApp without WhatsApp credentials

- Open **Playground** and send "Hello". A deterministic safe greeting is returned.
- Send "I need a quotation for 10 extinguishers." A test CRM lead is created. Without approved matching knowledge the assistant offers human follow-up.
- Open **Inbox** to inspect the transcript, take over/resume AI, send simulated manual replies, and review drafts.
- In **Settings**, enter the base URL (e.g. your NX Matrix gateway `http://127.0.0.1:31415/v1`), exact model ID and API key, save and test. The test calls only the configured model, and can incur provider charges. No key is returned to the UI.
- Open **Knowledge**, sync the company's live website, inspect the excerpts and approve only verified information. Your website must be reachable from the server. New or changed excerpts require separate approval. No business claims are pre-seeded.
- Use a fresh test customer ID, or resume AI on an existing test customer before testing RAG. A model request is made only when approved matching website chunks are found. Retrieval is lexical keyword overlap, not embeddings.
- Check **Activity** for sanitized event logs, and **Leads** for status changes.

## Architecture

```
WhatsApp Cloud webhook ─┐
Telegram private webhook ├─> signed ingress -> SQLite queue -> agent + approved RAG
QR POC bridge ──────────┘                                  |-> lead capture / handover
Dashboard sandbox ─────────────────────────────────────────|-> drafts / review
                                                                |-> delivery gate
                                                                |-> simulated / provider
```

Data is stored in `data/hub.sqlite`. Back up the database and CONFIG_SECRET securely, preferably with the service stopped. Provider API keys saved through Settings are encrypted using AES-256-GCM, with CONFIG_SECRET as the key source (ADMIN_TOKEN fallback if not set). Keep CONFIG_SECRET stable across restarts and independent of ADMIN_TOKEN. Customer records themselves are not encrypted at rest; use access-controlled encrypted storage. The service is single-instance, local-first, and has bounded history/retrieval, not a distributed queue.

## WhatsApp Cloud API (recommended for production)

Use an authorized Meta Business account with a WhatsApp Business app, registered number and API access. Start with Meta's dedicated test number.

Populate .env:
- WA_TOKEN: authorized access token
- WA_PHONE_ID: phone number ID, not the human-readable phone number
- WA_APP_SECRET: app secret used to validate webhook signatures
- WA_VERIFY_TOKEN: random webhook verification string you choose
- WA_GRAPH_VERSION: supported Graph API version displayed in your app configuration (format vNN.N)

Restart the service after editing. Expose **only webhook routes** through an HTTPS reverse proxy (or a controlled dev tunnel); bind the admin UI locally or behind trusted network/authentication. Set the webhook callback to `https://YOUR-HOST/webhooks/whatsapp`, use WA_VERIFY_TOKEN to verify, and subscribe to messages. Inbound notifications must pass the X-Hub-Signature-256 HMAC check and phone ID check. Duplicates are stored only once.

Keep LIVE_SEND=false while testing; simulated replies are not actually delivered. For QR, keep the separate dashboard live switch off as well. When business owners explicitly authorize real messages, test with a dedicated test account, then set LIVE_SEND=true locally and restart. Keep review mode enabled until response quality is verified. Approval only dispatches queued replies; delivery status is recorded independently. Free-form replies are restricted to the 24-hour window from the latest inbound message timestamp. Out-of-window sends are marked expired; template-based re-engagement is not implemented. Comply with Meta's policies, customer consent and privacy requirements. Messages are text only; media is recorded as unsupported attachment notices.

Official references:
- https://developers.facebook.com/docs/graph-api/webhooks/getting-started
- https://developers.facebook.com/docs/whatsapp/cloud-api/overview

## Telegram text assistant

Create a bot with BotFather and get its token. Set TELEGRAM_TOKEN, a random TELEGRAM_WEBHOOK_SECRET (letters/digits/underscore/hyphen), and TELEGRAM_ALLOWED_USERS as comma-separated numeric Telegram user IDs (not names).
Only private messages from these users are accepted. After exposing the webhook via HTTPS, register using the Bot API `setWebhook` method with URL `https://YOUR-HOST/webhooks/telegram` and the same secret_token. Do this on your trusted machine; do not expose the token in logs or browser history. Restart with LIVE_SEND=false until ready. Telegram uses separate history from the business inbox. It can perform text LLM tasks; Instagram/video extraction, document processing, arbitrary tools and task execution are not yet implemented.
Bot API reference: https://core.telegram.org/bots/api#setwebhook

## Optional QR POC

The separate qr/ worker uses the unofficial whatsapp-web.js adapter. It is experimental, can break or create account restrictions, and is **not recommended for production**. Use a separate authorized test account and never connect a real customer number for testing.

1. Set QR_ENABLED=true, keep LIVE_SEND=false, restart hub.
2. From CMD: `cd qr`, `npm install`, `npm start`.
3. On a different device scan the QR code shown in the terminal. Persist and protect qr/.session.
4. Inbox receives supported one-to-one text messages. In dry run the hub never lets this worker claim live messages. To enable approved test delivery, use Overview → Enable live with the connected QR worker.

The worker requires Chromium/Puppeteer dependencies and internet access. QR pairing was reported connected by the operator in v1.0, but the upgraded adapter has not been exercised against a real account. Handles private number or LID identifiers, not group conversations.

## Docker

Copy/generate .env secrets as above; change the LLM_BASE_URL for a host-based provider to `http://host.docker.internal:31415/v1` (your provider must allow connections from the container; keep its endpoint private). Docker Compose exposes only local port 3035 and persists SQLite via a named volume.

```bash
docker compose up -d --build
docker compose logs -f hub
docker compose down
```

QR worker is intentionally excluded from the main image. Never run two instances against the same SQLite data directory. Use TLS, admin authentication/rate limiting at the gateway, webhook request limits and monitored backups for any public deployment. Docker recipe is supplied but not built in this environment.

## Tests

```bash
npm test
npm run build
```

Functional tests use a mock website and LLM, ephemeral database and signed synthetic webhook events; they cannot send real customer messages. An optional Python Playwright UI smoke test is included: install Python Playwright and its Chromium browser, build UI, then `python test/ui-smoke.py`. Optional CHROMIUM_PATH and UI_SCREENSHOT environment variables select a browser and screenshot destination.

## Existing GitHub projects reviewed before this build

- [Karma website backup](https://github.com/ns-matrix/karmafireprotection_Backup): public HTML/JS + Supabase admin, suitable as a knowledge source but its README warns that mockup content needs verification.
- [WhatsApp Message Manager Android](https://github.com/ns-matrix/whatsapp-message-manager-android): WebView companion only; separate Node backend not present in that repository.
- [NX Agent Studio](https://github.com/ns-matrix/nx-agent-studio): Python/FastAPI SQLite orchestration for synthetic agents, not a Node messaging service.
- [NX Matrix Teams AI](https://github.com/ns-matrix/nxmatrix-teams-ai): Python Teams bot, useful provider configuration pattern, not reusable directly for these channels.

This package is a standalone new implementation; no repository or live services were modified.

## Scope and reliability

- Review-by-default and LIVE_SEND=false protect against accidental customer delivery. Explicitly approve business facts and replies. AI responses can still be inaccurate and require human verification, especially technical fire-safety questions.
- No bulk outbound marketing, templates, autonomous external action, media extraction, Supabase sync, or notifications to a separate human inbox.
- Lead capture uses simple heuristic matching; update statuses in the dashboard. Human handover pauses AI for that contact; use inbox for manual handling.
- Recovery flags interrupted and uncertain delivery jobs rather than blindly re-sending. Inspect provider delivery status manually before any retry. Provider status is HTTP acceptance, not recipient read/delivery.
- The admin bearer token is stored in browser sessionStorage, intended for a trusted local operator. Public production requires stronger access controls, rate limits, retention rules, encryption at rest, robust review and monitoring.
- Actual Meta, Telegram, QR account and live LLM connectivity require your credentials and were not tested. The included synthetic test suite does not use external delivery.
