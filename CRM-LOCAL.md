# NX Agent Hub — Local customer operations

Design reference: [WACRM](https://github.com/ArnasDon/wacrm), [Fabula CRM documentation](https://fabulacrm.tech/docs). This release implements independent CRM functionality in the existing React/Node/SQLite application. No WACRM hosting, Supabase, paid service or copied interface is needed. Keep the existing WhatsApp QR worker and session. WhatsApp and remote LLMs still require network access; the database, scheduler, dashboard and deterministic exact-match automation run locally.

## Setup and daily workflow

1. Stop both previous Hub and QR terminals; back up `.env`, `data` and QR session folder. Pull using `git pull --ff-only`, run `upgrade.cmd` and `start-hub.cmd`.
2. Open http://127.0.0.1:3035 and sign in with your existing admin token. Scan QR only if the stored session requires pairing. Keep dry run on while testing.
3. In Knowledge, sync the company website and approve accurate entries. In CRM → Catalogue, publish verified products and prices; these sync to approved product knowledge. Deactivating a product removes its knowledge approval. Payment links are included only in explicitly requested order drafts, not in model context.
4. In CRM → Team, create the local staff directory. In Contacts, assign conversations, add tags and record explicit opt-in. For private notes and editable/custom fields, use Memory. The staff directory is an assignment feature, not separate user authentication.
5. AI enquiry leads from real WhatsApp contacts automatically enter the Deals pipeline. Move between new, qualified, proposal, won, lost; use Schedule to create an appointment request. The existing assistant collects customer details, asks follow-up questions, and saves conversation memory. It cannot claim a confirmed appointment or completed order. Staff confirms resource/time, product availability, taxes and payment. 
6. Under Calendar, first create resources (person/room), then create a requested or confirmed booking. Confirmed overlapping bookings for the same resource are rejected. Reminder time must precede start. Confirmed future bookings may create one reminder review draft for opted-in QR contacts. If a booking changes after its reminder draft was created, that draft is cancelled; staff should manually create a new reminder if needed. Export confirmed appointments as ICS for manual Google Calendar import. The local time picker uses the browser timezone and stores UTC; reminder text uses India time (IST).
7. Under Orders create an order using a saved catalogue item and quantity. The unit price and payment link are snapshotted at creation; no card information or payment processing. Create reply draft once; open customer chat and review. Cancelling rejects unsent order drafts.
8. Campaigns allow up to 100 explicitly opted-in QR contacts, with a scheduled time; due campaigns create individual Inbox review drafts, **not automatic sends**. A STOP/unsubscribe message immediately revokes campaign consent and cancels unsent campaign/reminder drafts. Cancellation also rejects unsent drafts. Already sent or in-flight external messages cannot be recalled. Follow applicable WhatsApp policies, consent rules and official template requirements. QR mode remains an unofficial POC, not a production-supported WhatsApp Business API, and accounts can be restricted.
9. Automations are exact-message keyword rules, e.g. `menu` → `1. Services / 2. Quotation`. Create another rule for `1`, etc. Rules run after emergency, opt-out, human-handover and verified office safeguards; they create review drafts, and new customer messages supersede old rule drafts. Sandbox replies are simulated. This is not a visual flow editor or interactive WhatsApp button template.
10. The scheduler checks due work approximately every five seconds while the local Hub runs. Jobs are persisted and duplicate drafts prevented. Shut down the laptop and jobs wait until restart; elapsed past appointments do not generate reminders. Inbox is the place to approve or reject drafts. Real outbound delivery remains controlled by the existing live-send switch and adapter, never by CRM scheduling.

## Local API and MCP

The existing administrator-authenticated REST API is reused: `GET /api/crm` returns workspace records; `POST /api/crm/contacts`, `members`, `deals`, `products`, `orders`, `order-draft`, `resources`, `bookings`, `campaigns`, `campaign-cancel`, `rules` validate updates. Use only the local loopback address. The API inherits the existing single-admin trust model, not scoped external API keys or per-user permissions.

A small read-only stdio MCP bridge supports the 2025-06-18 initialization protocol. It calls the authenticated local `GET /api/crm/public-catalogue` endpoint and returns published products, price in paise, calendar resources and reserved time intervals only. No customer names, messages, contact IDs, payments or write/send tools. Start the main Hub first. For compatible MCP clients configure the executable as `node` and arguments:

```json
{
  "mcpServers": {
    "nx-crm": {
      "command": "node",
      "args": ["--env-file=C:/path/to/whatsapp-Agent/.env", "C:/path/to/whatsapp-Agent/server/crm-mcp.mjs"]
    }
  }
}
```

Replace paths with your installation. Do not copy tokens into the client config or public repository. The bridge uses existing `ADMIN_TOKEN` and `PORT` from the local env file; do not share it with an untrusted process. For diagnostics launch `npm run mcp` in the repo (stdio is not an interactive chat command). Tested protocol discovery and rejection of unknown write tools, not a live Claude client.

## Deliberate limits and next steps

This is a single-workspace local CRM extension, not a full multi-tenant WACRM replacement. Individual team login/roles, agency client separation, remote mobile push, Google Calendar OAuth sync, outbound webhook subscriptions, visual workflow builder, WhatsApp interactive button templates and automatic confirmed bookings/payments are **not implemented**. Existing official Cloud API webhook verification remains available; campaigns currently use known QR contacts and create drafts. Free upstream LLM models remain unpredictable; the new scheduler and exact-match rules do not rely on LLM latency. 
