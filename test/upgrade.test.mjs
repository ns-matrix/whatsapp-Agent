import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';
import { openStore } from '../server/core.mjs';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
test('v1.0 schema migrates without deleting saved knowledge or credentials',()=>{
 const dir=mkdtempSync(join(tmpdir(),'nx-upgrade-')),path=join(dir,'old.sqlite');
 const old=new DatabaseSync(path);
 old.exec(`CREATE TABLE knowledge(id TEXT PRIMARY KEY,url TEXT,text TEXT,updated TEXT,approved INTEGER DEFAULT 0);
 CREATE TABLE leads(contact TEXT PRIMARY KEY,requirement TEXT,state TEXT DEFAULT 'new',updated TEXT);
 INSERT INTO knowledge VALUES ('old','https://karmafireprotection.com/','Old approved knowledge','2026-12-01',1);
 INSERT INTO leads VALUES ('old-customer','Old enquiry','new','2026-12-01');`);
 old.close();
 const s=openStore(path,'secret');assert.equal(s.get("SELECT text FROM knowledge WHERE id='old'").text,'Old approved knowledge');assert.equal(s.get("SELECT details FROM leads WHERE contact='old-customer'").details,'{}');s.db.close();rmSync(dir,{recursive:true});
});
test('catalogue, service extraction, live QR switch, LID and structured lead capture',async t=>{
 const env={ADMIN_TOKEN:'test-upgrade-only-token',DB_PATH:':memory:',QR_ENABLED:'true',LIVE_SEND:'false',LLM_BASE_URL:'http://mock.local/v1',LLM_MODEL:'mock'};
 let llmCalls=[];
 const fake=async(url,opts)=>{
  if(url==='https://karmafireprotection.com/')return new Response('<main><div><h3>Fire Hydrant System</h3><p>Fixture describes inspection and servicing of a fire hydrant network.</p></div><div><h3>Maintenance &amp; Inspection</h3><p>Fixture describes annual maintenance visits and service scheduling.</p></div></main><main><div><h3>Fire Hydrant System</h3><p>Fixture describes duplicate mobile service card.</p></div></main>',{headers:{'content-type':'text/html'}});
  if(url==='http://mock.local/v1/chat/completions'){llmCalls.push(JSON.parse(opts.body));return Response.json({choices:[{message:{content:JSON.stringify({action:'reply',intent:'maintenance',reply:'Absolutely, we can record your maintenance enquiry. Could you share your preferred visit time?',lead:true,handover:false,details:{customerName:'Asha',siteLocation:'Andheri',company:'Invented Company',service:'AMC',requirement:'maintenance'}})}}]});}
  throw Error('Unexpected external request');
 };
 const {app,s,drain}=createApp(env,fake),server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 t.after(()=>{server.close();s.db.close()});
 const base='http://127.0.0.1:'+server.address().port;
 const api=async(path,method='GET',body)=>fetch(base+'/api'+path,{method,headers:{Authorization:'Bearer '+env.ADMIN_TOKEN,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 const state=async()=> (await api('/state')).json();
 const send=async(id,body)=>api('/qr/inbound','POST',{id,external:'1234567890@lid',body,name:'Test alias'});
 await t.test('extract service cards once, approve explicitly',async()=>{const r=await (await api('/knowledge/sync','POST')).json();assert.equal(r.services,2);assert.equal((await state()).knowledge.filter(k=>k.kind==='service').length,2);assert.equal((await state()).knowledge.filter(k=>k.approved).length,0);await api('/knowledge/approve-website','POST',{confirm:true});assert.equal((await state()).knowledge.filter(k=>k.approved).length,2)});
 let manual;
 await t.test('create, edit and retain a manual product or service entry',async()=>{manual=(await (await api('/knowledge/manual','POST',{title:'AMC packages',kind:'service',keywords:'maintenance amc',text:'Fixture: maintenance visits are by quotation.',approved:true})).json()).id;assert.ok(manual.startsWith('manual-'));await api('/knowledge/manual/'+manual,'PUT',{title:'AMC packages',kind:'service',keywords:'maintenance amc',text:'Fixture: contact the team to confirm scope.',approved:true});await api('/knowledge/sync','POST');assert.ok((await state()).knowledge.find(k=>k.id===manual).text.includes('confirm scope'))});
 await t.test('LID private conversation, dry run and no real outbound',async()=>{await api('/mode','PUT',{mode:'auto'});await send('m1','Hello');await drain();assert.equal((await state()).messages.at(-1).state,'simulated');assert.equal((await api('/qr/claim','POST')).status,403);await send('m1','Hello');await drain();assert.equal((await state()).messages.length,2)});
 await t.test('live switch requires ready heartbeat and explicit consent',async()=>{assert.equal((await api('/qr/live','PUT',{enabled:true,confirm:true})).status,409);await api('/qr/heartbeat','POST',{status:'ready'});assert.equal((await api('/qr/live','PUT',{enabled:true})).status,400);assert.equal((await api('/qr/live','PUT',{enabled:true,confirm:true})).status,200);assert.equal((await state()).qrLive,true);assert.equal(await (await api('/qr/claim','POST')).json(),null)});
 await t.test('grounded structured reply, evidence-validated lead, mock QR claim only',async()=>{await send('m2','My name is Asha. I need AMC maintenance. Location: Andheri.');await drain();const d=await state(),lead=JSON.parse(d.leads[0].details);assert.equal(lead.customerName,'Asha');assert.equal(lead.siteLocation,'Andheri');assert.equal(lead.service,'AMC');assert.equal(lead.company,undefined);assert.ok(llmCalls.at(-1).messages[0].content.includes('confirm scope'));const claimed=await (await api('/qr/claim','POST')).json();assert.equal(claimed.to,'1234567890@lid');assert.ok(claimed.body.includes('preferred visit'));await api('/qr/result','POST',{id:claimed.id,ok:true});assert.equal((await state()).messages.find(x=>x.id===claimed.id).state,'sent');assert.equal(await (await api('/qr/claim','POST')).json(),null)});
 await t.test('follow-up context persists and toggle off stops delivery',async()=>{await api('/qr/live','PUT',{enabled:false});await send('m3','Tomorrow morning');await drain();assert.equal((await state()).messages.at(-1).state,'simulated');assert.ok(llmCalls.at(-1).messages.some(m=>m.content.includes('I need AMC')));assert.equal((await api('/qr/claim','POST')).status,403);assert.equal((await api('/knowledge/manual/'+manual,'DELETE')).status,200)});
});
