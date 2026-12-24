@echo off
cd /d "%~dp0"
echo Stop any running Hub and QR processes first.
git pull --ff-only
if errorlevel 1 exit /b 1
call upgrade.cmd
