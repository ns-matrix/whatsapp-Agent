import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp as createNativeApp} from '../server/app.mjs';
const createApp=(...args)=>{const result=createNativeApp(...args);result.s.set('engineMode','llm');return result};
import {intake} from '../server/core.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('persistent per-customer memory, custom collection fields, notes, evidence, workflow and restart',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'nx-customer-memory-'));
 const env={ADMIN_TOKEN:'fixture-memory-admin-token',DB_PATH:join(dir,'test.sqlite'),LLM_BASE_URL:'http://mock.invalid/v1',LLM_MODEL:'fixture',QR_ENABLED:'true',LIVE_SEND:'false'};
 const calls=[];let customKey='';
 const mock=async(url,opts)=>{
  assert.equal(url,'http://mock.invalid/v1/chat/completions');
  const payload=JSON.parse(opts.body);calls.push(payload);
  const text=payload.messages.at(-1).content;
  let details={},lead=true;
  if(text.includes('Asha'))details={customerName:'Asha',service:'AMC',siteLocation:'Andheri',requirement:'annual maintenance',[customKey]:'Factory'};
  else if(text.includes('Navi Mumbai'))details={siteLocation:'Navi Mumbai',[customKey]:'Office'};
  else if(text.includes('Bala'))details={customerName:'Bala',company:'Invented company',[customKey]:'Factory'};
  else if(text.includes('I am Mira')){lead=false;details={customerName:'Mira'};}
  else details={siteLocation:'Andheri',[customKey]:'Factory'};
  return Response.json({model:'fixture',choices:[{message:{content:JSON.stringify({action:'reply',reply:'Thanks. I can help capture your requirements.',intent:'service_enquiry',language:'English',summary:'Current enquiry context: '+text,next_action:'Request relevant missing fields',lead,details})}}]});
 };
 let service,server,api,drain,s;
 async function launch(){
  service=createApp(env,mock);({s,drain}=service);server=service.app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const base='http://127.0.0.1:'+server.address().port;
  api=(path,method='GET',body)=>fetch(base+'/api'+path,{method,headers:{Authorization:'Bearer '+env.ADMIN_TOKEN,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 }
 async function stop(){await new Promise(r=>server.close(r));s.db.close();}
 await launch();t.after(async()=>{await stop();rmSync(dir,{recursive:true,force:true})});
 const send=async(external,id,body)=>{const r=await api('/qr/inbound','POST',{external,id,body});assert.equal(r.status,200);await drain();};
 const a='qr:1234567890@lid',b='qr:9988776655@lid';
 const path=id=>'/memory/contact/'+encodeURIComponent(id);
 const profile=async id=>(await api(path(id))).json();
 function by(p,key){return p.fields.find(f=>f.key===key)?.memory}
 await t.test('custom required field creation and collection order',async()=>{
  const r=await api('/memory/fields','POST',{label:'Building type',description:'Type of building requested',required:true,enabled:true,position:4});assert.equal(r.status,200);customKey=(await r.json()).key;assert.ok(customKey.startsWith('custom_'));
  assert.equal((await api('/memory/fields','POST',{label:'OTP',description:'collect OTP'})).status,400);
 });
 await t.test('LLM captures explicit customer context and custom field evidence',async()=>{
  await send('1234567890@lid','a1','My name is Asha. I need AMC annual maintenance. Location: Andheri. Building type: Factory.');
  const p=await profile(a);assert.equal(by(p,'customerName').value,'Asha');assert.equal(by(p,customKey).value,'Factory');assert.equal(by(p,customKey).evidence_id,'qr:a1');assert.equal(p.stage,'ready_for_review');assert.equal(p.completed,p.required);assert.match(p.summary,/Asha/);
  assert.match(calls.at(-1).messages[0].content,/Building type/);
 });
 await t.test('staff notes private by default, shared note context and locked data',async()=>{
  await api(path(a)+'/field/siteLocation','PUT',{value:'Powai',locked:true});
  await api(path(a)+'/notes','POST',{body:'PRIVATE STAFF ONLY: confidential note',shareAI:false});
  await api(path(a)+'/notes','POST',{body:'SHARED: contact during office hours',shareAI:true});
  await send('1234567890@lid','a2','Actually location: Navi Mumbai. Building type: Office.');
  const p=await profile(a);assert.equal(by(p,'siteLocation').value,'Powai');assert.equal(by(p,'siteLocation').locked,1);assert.equal(by(p,customKey).value,'Office');assert.ok(p.events.some(e=>e.field_key===customKey&&e.previous==='Factory'&&e.value==='Office'));assert.ok(!calls.at(-1).messages[0].content.includes('PRIVATE STAFF ONLY'));assert.match(calls.at(-1).messages[0].content,/SHARED: contact during office hours/);assert.match(calls.at(-1).messages[0].content,/Powai/);
 });
 await t.test('separate customer scope and fabricated field rejected',async()=>{
  await send('9988776655@lid','b1','My name is Bala. Need information.');
  const p=await profile(b);assert.equal(by(p,'customerName').value,'Bala');assert.equal(by(p,customKey),null);assert.equal(by(p,'company'),null);assert.ok(!calls.at(-1).messages[0].content.includes('Powai'));assert.ok(!calls.at(-1).messages[0].content.includes('SHARED: contact during office hours'));assert.equal(p.stage,'collecting');
  const note=(await profile(a)).notes[0];assert.equal((await api(path(b)+'/notes/'+note.id,'DELETE')).status,400);
 });
 await t.test('name can be remembered before a lead is created',async()=>{
  await send('8877665544@lid','m1','I am Mira.');
  const p=await profile('qr:8877665544@lid');assert.equal(by(p,'customerName').value,'Mira');assert.equal(p.leadState,null);
 });
 await t.test('persistent summary and fields survive long history and server restart',async()=>{
  for(let i=0;i<35;i++){const id=intake(s,{channel:'qr',external:'1234567890@lid',id:'old'+i,body:'Generic follow-up '+i});s.run("UPDATE messages SET state='handled' WHERE id=?",id);}
  await stop();await launch();const p=await profile(a);assert.equal(by(p,customKey).value,'Office');assert.equal(by(p,'siteLocation').value,'Powai');
  await send('1234567890@lid','a3','What about our Factory enquiry?');
  const prompt=calls.at(-1).messages[0].content;assert.match(prompt,/Powai/);assert.match(prompt,/olderRelevant/);assert.match(prompt,/Factory/);assert.match(prompt,/priorSummary/);assert.ok(!prompt.includes('PRIVATE STAFF ONLY'));
  const q=(await (await api(path(a)+'?limit=5')).json());assert.equal(q.history.length,5);assert.equal(q.hasMore,true);
  const older=(await (await api(path(a)+'?limit=5&before='+q.before)).json());assert.ok(older.history.every(x=>x.seq<q.before));const report=(await (await api('/reports')).json()).reports.find(x=>x.id===a);assert.ok(report.memoryFields.some(f=>f.key===customKey));assert.equal(report.memoryStage,'ready_for_review');
 });
 await t.test('staff can disable a field while keeping its historical value',async()=>{
  const r=await api('/memory/fields/'+customKey,'PUT',{label:'Building type',description:'Type of building requested',required:true,enabled:false,position:4});assert.equal(r.status,200);const p=await profile(a);assert.equal(p.fields.find(f=>f.key===customKey).enabled,0);assert.ok(by(p,customKey).value);assert.equal((await api(path(a)+'/field/siteLocation','PUT',{value:'',locked:true})).status,200);assert.equal((await profile(a)).stage,'collecting');
 });
 assert.ok(calls.every(c=>c.model==='fixture'));
});
