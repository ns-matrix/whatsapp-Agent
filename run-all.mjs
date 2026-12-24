import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
const root=process.cwd(),port=process.env.PORT||3035;
const url='http://127.0.0.1:'+port;
const healthy=()=>fetch(url+'/health',{signal:AbortSignal.timeout(1000)}).then(r=>r.ok).catch(()=>false);
if(await healthy()){console.error('Hub already running. Stop the existing server and QR worker before launching.');process.exit(1);}
if(!existsSync('node_modules')||!existsSync('dist')){console.error('Run setup.cmd first.');process.exit(1);}
const qrEnabled=process.env.QR_ENABLED==='true';
if(qrEnabled&&!existsSync('qr/node_modules')){console.error('Run cd qr && npm install first.');process.exit(1);}
const children=[];let stopping=false;
const stop=(code=0)=>{if(stopping)return;stopping=true;for(const c of children)c.kill();setTimeout(()=>process.exit(code),500);};
process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
const child=(args,cwd)=>{const c=spawn(process.execPath,args,{cwd,stdio:'inherit',env:process.env});children.push(c);c.on('exit',code=>{if(!stopping){console.error('A service stopped. Restart the launcher after checking the error.');stop(code||1);}});return c;};
child(['server/index.mjs'],root);
for(let i=0;i<30&&!await healthy();i++)await new Promise(r=>setTimeout(r,500));
if(!await healthy()){console.error('Server did not start');stop(1);}
else{if(qrEnabled)child(['worker.mjs'],resolve(root,'qr'));console.log('Open '+url+' (keep this window running)');}
