# PC installation

[Back to README](../README.md)

Install Git and Node.js 24 LTS. Node 22.13+ is the declared minimum.

## Windows CMD
```cmd
git clone -b feature/android-termux-24x7 https://github.com/ns-matrix/whatsapp-Agent.git
cd whatsapp-Agent
setup.cmd
notepad .env
npm start
```
Open http://127.0.0.1:3035 and sign in with ADMIN_TOKEN from .env. Keep LIVE_SEND=false.

For optional QR testing, stop npm start, set QR_ENABLED=true in .env, then:
```cmd
cd qr
npm install
cd ..
start-hub.cmd
```
Scan using an authorized separate test account. Keep the console open. Optional install-autostart.cmd creates a startup shortcut after confirmation; it starts after Windows sign-in, not before.

## Linux/macOS
```bash
git clone -b feature/android-termux-24x7 https://github.com/ns-matrix/whatsapp-Agent.git
cd whatsapp-Agent
cp .env.example .env
chmod 600 .env
node -e 'const fs=require("fs"),c=require("crypto");let x=fs.readFileSync(".env","utf8");for(const k of ["ADMIN_TOKEN","CONFIG_SECRET"])x=x.replace(new RegExp("^"+k+"=$","m"),k+"="+c.randomBytes(32).toString("hex"));fs.writeFileSync(".env",x)'
npm ci
npm run build
npm start
```
For QR, stop the backend, install dependencies in qr/ and launch node --env-file-if-exists=.env run-all.mjs from the root with QR_ENABLED=true. Chromium dependencies vary by OS.

## Updates and backups
Stop all processes. Back up .env, data/ and qr/.session/ privately. Run git pull --ff-only, then upgrade.cmd on Windows or npm ci and npm run build on Linux/macOS. Restart. Never commit private data or run two instances against one database.

## Docker and tests
See [API reference](REFERENCE.md) for Docker and testing instructions. Run npm test and npm run build. No live customer delivery during tests.
