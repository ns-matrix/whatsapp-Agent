@echo off
cd /d "%~dp0"
echo This adds the Hub launcher to your Windows Startup folder. It runs after sign-in.
echo Use only on a trusted PC. It uses the last saved live delivery setting.
choice /M "Install startup shortcut"
if errorlevel 2 exit /b
powershell -NoProfile -Command "$w=New-Object -ComObject WScript.Shell; $s=$w.CreateShortcut([IO.Path]::Combine([Environment]::GetFolderPath('Startup'),'NX Agent Hub.lnk')); $s.TargetPath=[IO.Path]::Combine((Get-Location).Path,'start-hub.cmd'); $s.WorkingDirectory=(Get-Location).Path; $s.Save()"
echo To disable auto-start, delete NX Agent Hub.lnk from shell:startup.
pause
