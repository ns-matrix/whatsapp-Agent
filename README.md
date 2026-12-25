<p align="center"><img src="https://raw.githubusercontent.com/ns-matrix/whatsapp-Agent/main/assets/nx-agent-hub-banner.webp" alt="NX Agent Hub banner" width="100%"></p>
<p align="center"><img src="https://raw.githubusercontent.com/ns-matrix/whatsapp-Agent/main/assets/nx-agent-hub-logo.webp" alt="NX mascot" width="112"></p>
<h1 align="center">NX Agent Hub</h1>
<p align="center"><b>AI-powered WhatsApp CRM & automation</b><br>Always on. Always connected.</p>

<p align="center">
<img src="https://img.shields.io/badge/version-1.9.0-25D366" alt="Version">
<img src="https://img.shields.io/badge/Node.js-24_LTS-339933" alt="Node">
<img src="https://img.shields.io/badge/Android-Termux-134E4A" alt="Android">
<a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue" alt="MIT"></a>
</p>

## About

NX Agent Hub is a local-first AI messaging and customer relationship management platform. It combines WhatsApp and Telegram text automation, approved business knowledge, customer memory, lead capture and human review in a responsive dashboard. Originally developed for Karma Fire Protection LLP workflows, it supports configurable company knowledge and OpenAI-compatible model providers.

## Features

| Module | Capabilities |
| --- | --- |
| AI agent | Configurable LLM, hybrid routing, retries, structured response validation |
| WhatsApp | Official Cloud API and experimental QR adapter |
| CRM | Contacts, notes, tags, deals, catalogue, orders, resource booking and review queues |
| Knowledge | Public website import and approved facts |
| Memory | Persistent contact fields, history and summaries |
| Quality | Conversation Lab, diagnostics, reports and CSV/JSON exports |
| Deployment | Windows, Linux/macOS, Docker and experimental Android Termux supervision |

## Architecture

```mermaid
flowchart TD
    A[WhatsApp / Telegram / Playground] --> B[Express ingress and queue]
    B --> C[Agent and approved knowledge]
    C --> D[OpenAI-compatible LLM]
    C --> E[SQLite CRM and memory]
    C --> F[Review and delivery gate]
    G[React dashboard] --> B
    H[Android Termux supervisor] --> B
```

React 19, TypeScript, Vite, Express 5, Node.js 24 recommended, SQLite. The QR worker uses Chromium and whatsapp-web.js.

## Quick start

### Windows PC (CMD)
```cmd
git clone -b feature/android-termux-24x7 https://github.com/ns-matrix/whatsapp-Agent.git
cd whatsapp-Agent
setup.cmd
npm start
```
For QR dependencies and startup see the [PC setup guide](docs/SETUP-PC.md).

### Android phone (Termux)
Install [Termux](https://f-droid.org/packages/com.termux/) and [Termux:Boot](https://f-droid.org/packages/com.termux.boot/) from the same distribution. Open both once.
```bash
pkg update
pkg install git
git clone -b feature/android-termux-24x7 https://github.com/ns-matrix/whatsapp-Agent.git
cd whatsapp-Agent
bash android/install.sh
bash android/hub.sh start
```
See [Android setup](docs/SETUP-ANDROID.md) for configuration, QR, battery restrictions, reboot and manual stop.

Open **http://127.0.0.1:3035** and use ADMIN_TOKEN from your private .env. Keep live delivery disabled until authorized testing is complete.

## Documentation

| Guide | Description |
| --- | --- |
| [PC setup](docs/SETUP-PC.md) | Windows, Linux, macOS and upgrades |
| [Android setup](docs/SETUP-ANDROID.md) | Termux installation and background controls |
| [Configuration](docs/CONFIGURATION.md) | AI provider, CRM and messaging setup |
| [API and deployment reference](docs/REFERENCE.md) | Webhooks, Docker, testing and security |
| [CRM guide](CRM-LOCAL.md) | Local CRM workflows |
| [Company directory](CHAT-DIRECTORY.md) | Verified company and branch data |
| [Release history](CHANGELOG.md) | Version-by-version changes |
| [MIT License](LICENSE) | Software licensing |

## Reliability and security

Android 24/7 operation is experimental and has not been verified on a physical device. Android can terminate background processes. QR uses an unofficial adapter and Chromium without its normal sandbox on Android; prefer official Cloud API for production. Never expose the admin dashboard publicly. Keep credentials, customer records and sessions private. AI output requires verification; no booking or quotation should be treated as confirmed without staff approval.

## License

Software is licensed under the [MIT License](LICENSE). Third-party dependencies and branding assets remain subject to their applicable rights and terms. NX Agent Hub is not affiliated with WhatsApp, Meta, Telegram or Termux.
