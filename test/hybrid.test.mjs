import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {intake,signature} from '../server/core.mjs';
import {saveRouting} from '../server/skills.mjs';
const env={ADMIN_TOKEN:'fixture-only-admin-key',DB_PATH:':memory:',LLM_BASE_URL:'http://mock.invalid/v1',LLM_MODEL:'primary',LIVE_SEND:'false',QR_ENABLED:'true'};
const inq=(s,id,body,external='sample')=>intake(s,{channel:'sandbox',external,id,body});
const out=s=>s.all("SELECT * FROM messages WHERE direction='out'");
const answer=()=>Response.json({model:'fixture',usage:{prompt_tokens:100,completion_tokens:50},choices:[{message:{content:JSON.stringify({action:'reply',reply:'Could you clarify?',intent:'other',details:{}})}}]});
test('hybrid: greeting, acknowledgement and quote capture without provider calls',async()=>{
 let calls=0;const {s,drain}=createApp(env,async()=>{calls++;throw Error('unexpected')});
 inq(s,'1','Hello');await drain();inq(s,'2','OK');await drain();inq(s,'3','I need a quotation for 10 extinguishers');await drain();
 assert.equal(calls,0);assert.equal(out(s).length,2);assert.equal(out(s).at(-1).origin,'skill');assert.match(out(s).at(-1).body,/name/);
 assert.equal(s.get("SELECT value FROM customer_memory WHERE field_key='quantity'").value,'10 extinguishers');
 inq(s,'4','My name is Dev');await drain();assert.equal(s.get("SELECT value FROM customer_memory WHERE field_key='customerName'").value,'Dev');assert.match(out(s).at(-1).body,/area/);
 inq(s,'5','Site at Powai');await drain();assert.equal(s.get("SELECT value FROM customer_memory WHERE field_key='siteLocation'").value,'Powai');assert.equal(calls,0);
 s.db.close();
});
test('combined greeting quotation and team request records quote and hands off once',async()=>{
 const {s,drain}=createApp(env,async()=>{throw Error('unexpected model call')});
 inq(s,'1','HelloI need a quotation for 10 extinguishersCan I speak to your team?');await drain();
 assert.equal(out(s).length,1);assert.match(out(s)[0].body,/10 extinguishers/);assert.equal(s.get('SELECT mode FROM contacts').mode,'human');
 assert.equal(s.get("SELECT value FROM customer_memory WHERE field_key='quantity'").value,'10 extinguishers');
 assert.match(s.get('SELECT summary FROM customer_profiles').summary,/handover/);s.db.close();
});
test('complex query calls model with output cap and bounded compact context',async()=>{
 let payload;const {s,drain}=createApp(env,async(_u,o)=>{payload=JSON.parse(o.body);return answer()});
 inq(s,'1','Could you explain the differences?');await drain();assert.equal(payload.max_tokens,450);assert.equal(out(s).length,1);assert.equal(out(s)[0].origin,'llm');s.db.close();
});
test('expired hybrid turn does not start a provider or generate a fallback',async()=>{
 let calls=0;const {s,drain}=createApp(env,async()=>{calls++;return answer()});
 const id=inq(s,'1','Could you explain the differences?');s.run('UPDATE messages SET received_ms=? WHERE id=?',Date.now()-130000,id);await drain();assert.equal(calls,0);assert.equal(out(s).length,0);assert.equal(s.get('SELECT state FROM messages').state,'ai_failed');s.db.close();
});
test('hedged route does not launch backups when primary completes quickly',async()=>{
 const calls=[];const {s,drain}=createApp(env,async(_u,o)=>{calls.push(JSON.parse(o.body).model);return answer()});
 saveRouting(s,{engine:'hybrid',mode:'hedge',models:['backup','backup-2'],timeout:10,budget:12,output:350,retries:1,debounce:500,contacts:2});
 inq(s,'1','Could you explain the differences?');await drain();assert.deepEqual(calls,['primary']);assert.equal(out(s).length,1);s.db.close();
});
test('async playground intake returns 202 and allows another rapid message before processing',async t=>{
 const {app,s,drain}=createApp(env,async()=>answer());const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>{server.close();s.db.close()});
 const api=body=>fetch('http://127.0.0.1:'+server.address().port+'/api/sandbox',{method:'POST',headers:{Authorization:'Bearer '+env.ADMIN_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({external:'sample',body,async:true})});
 assert.equal((await api('Hello')).status,202);assert.equal((await api('I need a quotation for 10 extinguishers')).status,202);assert.equal(out(s).length,0);await drain();assert.equal(out(s).length,1);assert.match(out(s)[0].body,/10 extinguishers/);
});
test('Cloud API acceptance and signed read/delivery status, no real network calls',async t=>{
 const e={...env,LIVE_SEND:'true',WA_APP_SECRET:'fixture',WA_PHONE_ID:'12345',WA_TOKEN:'fixture',WA_GRAPH_VERSION:'v24.0'};
 const sent=[];const {app,s,drain}=createApp(e,async(url,o)=>{assert.match(url,/graph.facebook.com/);sent.push(JSON.parse(o.body));return Response.json({messages:[{id:'wamid.fixture'}]})});
 s.set('replyMode','auto');const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>{server.close();s.db.close()});
 const status=async(st,ts)=>{const body=JSON.stringify({object:'whatsapp_business_account',entry:[{changes:[{value:{metadata:{phone_number_id:'12345'},statuses:[{id:'wamid.fixture',status:st,timestamp:String(ts)}]}}]}]});return fetch('http://127.0.0.1:'+server.address().port+'/webhooks/whatsapp',{method:'POST',headers:{'Content-Type':'application/json','X-Hub-Signature-256':signature(e.WA_APP_SECRET,body)},body})};
 intake(s,{channel:'wa',external:'919999999999',id:'1',body:'Hello'});await drain();assert.equal(sent.length,1);assert.equal(out(s)[0].delivery_status,'accepted');
 assert.equal((await status('read',100)).status,200);await status('sent',101);assert.equal(out(s)[0].delivery_status,'read');assert.equal(sent.length,1);
});
test('benchmark and performance endpoints use synthetic enquiry only, report timings without CRM writes',async t=>{
 let payload;const {app,s}=createApp(env,async(_u,o)=>{payload=JSON.parse(o.body);return answer()});const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>{server.close();s.db.close()});
 const api=(path,method='GET')=>fetch('http://127.0.0.1:'+server.address().port+'/api'+path,{method,headers:{Authorization:'Bearer '+env.ADMIN_TOKEN}});
 const r=await api('/provider/benchmark','POST');assert.equal(r.status,200);const b=await r.json();assert.equal(b.results[0].ok,true);assert.equal(payload.max_tokens,450);assert.match(payload.messages.at(-1).content,/10 fire extinguishers/);assert.equal(s.get('SELECT COUNT(*) n FROM contacts').n,0);
 const perf=await (await api('/performance')).json();assert.equal(perf.model.count,0);assert.equal(perf.generated.count,0);
});
