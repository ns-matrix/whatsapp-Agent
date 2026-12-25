# Configuration and first run

[Back to README](../README.md)

Keep HOST=127.0.0.1, PORT=3035 and LIVE_SEND=false initially. Preserve ADMIN_TOKEN and CONFIG_SECRET. Local database: data/hub.sqlite.

1. Sign in at http://127.0.0.1:3035.
2. Settings: save the OpenAI-compatible base URL, exact model ID and API key; test the saved provider. On Android, desktop localhost is not phone localhost.
3. Knowledge: import the authorized public company website, inspect entries and approve verified facts.
4. Skills: choose Fast hybrid or LLM-first, configure routing and customer workflow.
5. Playground / Lab: test greetings, enquiries, customer fields and handover without live delivery.
6. Inbox and Memory: review replies, contact history, notes and captured fields.
7. Enable live delivery only after authorized testing. QR has a separate live switch; keep it off initially.

## Channels
Official WhatsApp Cloud API requires WA_TOKEN, WA_PHONE_ID, WA_APP_SECRET, WA_VERIFY_TOKEN and WA_GRAPH_VERSION plus a reachable HTTPS webhook. Telegram requires TELEGRAM_TOKEN, TELEGRAM_WEBHOOK_SECRET and TELEGRAM_ALLOWED_USERS. QR_ENABLED=true enables the experimental unofficial QR adapter. See [full API reference](REFERENCE.md) for webhook paths, setup and limitations.

## Privacy
Do not publish tokens, customer records, session files or logs. Customer data is not encrypted at rest by the app. External LLMs receive bounded conversation context. Use consent, trusted providers and appropriate retention controls. Never expose the local admin UI publicly.
