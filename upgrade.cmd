@echo off
cd /d "%~dp0"
echo Stop the previous Hub and QR terminals before running this upgrade.
echo Existing .env, data and qr session folders are not modified by this installer.
call npm ci
if errorlevel 1 exit /b 1
call npm run build
if errorlevel 1 exit /b 1
echo Upgrade complete. Run start-hub.cmd.
