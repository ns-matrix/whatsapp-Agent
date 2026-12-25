import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {intake} from '../server/core.mjs';
import {profile} from '../server/memory.mjs';
const env={ADMIN_TOKEN:'local-chat-fixture-only',DB_PATH:':memory:',QR_ENABLED:'true',LIVE_SEND:'false',LLM_BASE_URL:'http://mock.invalid/v1',LLM_MODEL:'auto'};
test('reported chat: ambiguous spelling, combined name/location, refilling and quantity keep separate evidence',async()=>{
 let calls=0;const {s,drain}=createApp(env,async()=>{calls++;throw Error('No external provider expected')});
 const cid='sandbox:fixture',send=async(id,body)=>{intake(s,{channel:'sandbox',external:'fixture',id,body});await drain();return s.get("SELECT body FROM messages WHERE direction='out' ORDER BY rowid DESC LIMIT 1").body};
 assert.match(await send('1','I want fiser estation'),/clarify/i);
 assert.match(await send('2','fire exentation 🧯'),/extinguisher/i);
 assert.match(await send('3','my name is nitin and location is powai'),/refilling/i);
 assert.match(await send('4','refilling'),/how many/i);
 await send('5','4');
 const p=profile(s,cid),by=Object.fromEntries(p.fields.map(x=>[x.key,x.memory?.value]));assert.equal(by.customerName,'nitin');assert.equal(by.siteLocation,'powai');assert.equal(by.service,'fire extinguisher');assert.equal(by.requirement,'refilling');assert.equal(by.quantity,'4');assert.equal(p.contact.mode,'auto');assert.equal(calls,0);s.db.close();
});
test('queue delay under two minutes receives a fresh execution budget',async()=>{
 let calls=0;const {s,drain}=createApp(env,async()=>{calls++;return Response.json({choices:[{message:{content:JSON.stringify({action:'reply',intent:'other',reply:'Which details would you like?',details:{}})}}]})});
 const id=intake(s,{channel:'sandbox',external:'queue',id:'1',body:'Could you explain the differences?'});s.run('UPDATE messages SET received_ms=? WHERE id=?',Date.now()-30000,id);await drain();assert.equal(calls,1);assert.equal(s.get('SELECT state FROM messages WHERE id=?',id).state,'handled');s.db.close();
});
test('authenticated company and QR chat sync: quotes, real ack status, manual-phone takeover and verified branch',async t=>{
 const {s,app,drain}=createApp(env,async()=>{throw Error('No external calls')});const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>{server.close();s.db.close()});
 const base='http://127.0.0.1:'+server.address().port;
 const req=async(path,body,method='POST',expected=200)=>{const r=await fetch(base+'/api/'+path,{method:body===undefined?'GET':method,headers:{Authorization:'Bearer '+env.ADMIN_TOKEN,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});const x=await r.json();assert.equal(r.status,expected,JSON.stringify(x));return x};
 const branch={name:'Fixture office',address:'Synthetic address only',locality:'Powai',phone:'',email:'',hours:'',lat:19.12,lng:72.91,verified:false};
 const {id}=await req('company/branches',branch);assert.equal(s.get('SELECT approved FROM knowledge WHERE id=?','company-branch-'+id).approved,0);
 await req('company/branches',{...branch,id,verified:true});await req('company/branches',{...branch,name:'Fixture farther branch',address:'Other synthetic address',locality:'Thane',lat:19.3,lng:73.0,verified:true});
 const external='100000@lid',cid='qr:'+external;
 await req('qr/inbound',{id:'loc1',external,body:'[Shared location pin]',type:'location',lat:19.121,lng:72.911});await drain();
 await req('qr/inbound',{id:'in1',external,body:'nearest branch?',type:'chat',quoteId:'loc1',quoteText:'[Shared location pin]'});await drain();
 const reply=s.get("SELECT * FROM messages WHERE direction='out' ORDER BY rowid DESC LIMIT 1");assert.match(reply.body,/Fixture office/);assert.match(reply.body,/straight-line/);assert.match(reply.body,/google.com\/maps/);assert.equal(s.get("SELECT quote_id FROM messages WHERE id='qr:in1'").quote_id,'loc1');
 await req('reply/'+encodeURIComponent(cid),{body:'Fixture manual answer',quoteId:'qr:in1'});const manual=s.get("SELECT * FROM messages WHERE origin='manual'");assert.equal(manual.quote_id,'in1');
 s.run("UPDATE messages SET state='sending' WHERE id=?",manual.id);await req('qr/result',{id:manual.id,ok:true,providerId:'out1'});await req('qr/ack',{id:'out1',ack:3});assert.equal(s.get('SELECT delivery_status FROM messages WHERE id=?',manual.id).delivery_status,'read');
 await req('qr/outbound',{id:'out1',external,body:'Fixture manual answer'});assert.equal(s.get("SELECT COUNT(*) n FROM messages WHERE provider_id='out1'").n,1);assert.equal(s.get('SELECT mode FROM contacts WHERE id=?',cid).mode,'auto');
 await req('qr/outbound',{id:'phone1',external,body:'Staff message from phone',quoteText:'nearest branch?',quoteId:'in1'});assert.equal(s.get('SELECT mode FROM contacts WHERE id=?',cid).mode,'human');assert.equal(s.get("SELECT origin FROM messages WHERE provider_id='phone1'").origin,'phone');await req('qr/ack',{id:'phone1',ack:2});assert.equal(s.get("SELECT delivery_status FROM messages WHERE provider_id='phone1'").delivery_status,'delivered');
 assert.equal(await (await fetch(base+'/health')).json().then(x=>x.liveSend),false);
});
test('legacy concatenated name and overwritten refill operation repair from saved evidence, not guesses',()=>{
 const {s}=createApp(env,async()=>{throw Error('no provider')});const cid='sandbox:old';
 const nameId=intake(s,{channel:'sandbox',external:'old',id:'old-name',body:'my name is nitin and location is powai'});
 const productId=intake(s,{channel:'sandbox',external:'old',id:'old-product',body:'fire exentation 🧯'});
 const refId=intake(s,{channel:'sandbox',external:'old',id:'old-refill',body:'refilling'});
 s.run("INSERT INTO customer_profiles(contact,updated) VALUES(?,?)",cid,new Date().toISOString());
 s.run("INSERT INTO leads(contact,details,updated) VALUES(?,?,?)",cid,JSON.stringify({customerName:'nitin and location is powai',service:'refilling'}),new Date().toISOString());
 for(const [field,value,id] of [['customerName','nitin and location is powai',nameId],['service','refilling',refId]])s.run("INSERT INTO customer_memory(contact,field_key,value,source,evidence_id,evidence,updated) VALUES(?,?,?,'customer',?,?,?)",cid,field,value,id,s.get('SELECT body FROM messages WHERE id=?',id).body,new Date().toISOString());
 const result=profile(s,cid);const fields=Object.fromEntries(result.fields.map(x=>[x.key,x.memory?.value]));assert.equal(fields.customerName,'nitin');assert.equal(fields.service,'fire extinguisher');assert.equal(fields.requirement,'refilling');assert.equal(result.fields.find(x=>x.key==='service').memory.evidence_id,productId);s.db.close();
});
