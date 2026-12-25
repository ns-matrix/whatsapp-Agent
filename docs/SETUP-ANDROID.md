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


[Back to README](../README.md)
