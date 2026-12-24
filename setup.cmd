@echo off
if not exist .env copy .env.example .env
node -e "const fs=require('fs'),c=require('crypto');let x=fs.readFileSync('.env','utf8');for(const k of ['ADMIN_TOKEN','CONFIG_SECRET'])x=x.replace(new RegExp('^'+k+'=\\s*$','gm'),k+'='+c.randomBytes(32).toString('hex'));fs.writeFileSync('.env',x)"
call npm ci
if errorlevel 1 exit /b 1
call npm run build
if errorlevel 1 exit /b 1
echo Open .env locally to get your admin token. Keep it private.
echo Launch using npm start, then open http://127.0.0.1:3035
