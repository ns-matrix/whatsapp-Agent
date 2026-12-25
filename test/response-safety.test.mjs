import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {intake,parseBusiness,completeDetailed,openStore} from '../server/core.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const env={ADMIN_TOKEN:'test-admin-fixture-only',DB_PATH:':memory:',LLM_BASE_URL:'http://mock.invalid/v1',LLM_MODEL:'auto',LIVE_SEND:'false',QR_ENABLED:'true'};
const valid={action:'reply',intent:'other',reply:'Could you clarify?',details:{}};
const res=(content,finish_reason='stop')=>Response.json({model:'auto-served',choices:[{finish_reason,message:{content}}]});
const message=(s,id,body,external='sample')=>intake(s,{channel:'sandbox',external,id,body});
test('strict parser rejects reasoning, incomplete JSON, invalid pipe enum, embedded reasoning and malformed ignore',()=>{
 for(const raw of ["Here's a thinking process: ...",JSON.stringify(valid).slice(0,-2),"Analysis: "+JSON.stringify(valid),JSON.stringify({...valid,intent:'greeting|quotation'}),JSON.stringify({...valid,reply:'Here is a thinking process: ...'}),JSON.stringify({...valid,action:'ignore'})])assert.throws(()=>parseBusiness(raw),/Blocked/);
 assert.equal(parseBusiness('```json\n'+JSON.stringify(valid)+'\n```').reply,valid.reply);
});
test('truncated final answer cannot be delivered even if JSON looks valid',async()=>{
 await assert.rejects(completeDetailed({baseURL:env.LLM_BASE_URL,model:'auto'},[],async()=>res(JSON.stringify(valid),'length')),/truncated/);
});
test('auto provider reasoning response remains blocked in sandbox and QR review',async()=>{
 const {s,drain}=createApp(env,async()=>res("Here's a thinking process: system prompt details."));
 s.set('modelRetries','0');
 message(s,'1','What are your service options?');
 intake(s,{channel:'qr',external:'12345678@lid',id:'2',body:'Tell me about your services'});
 await drain();assert.equal(s.get("SELECT COUNT(*) n FROM messages WHERE direction='out'").n,0);
 assert.equal(s.get("SELECT COUNT(*) n FROM messages WHERE state='ai_failed'").n,2);
 assert.equal(s.get("SELECT COUNT(*) n FROM ai_runs WHERE status='failed'").n,2);
 assert.ok(!JSON.stringify(s.all('SELECT * FROM ai_runs')).includes('system prompt details'));
 s.db.close();
});
test('short contextual name is captured without model, unrelated what question is not a name',async()=>{
 let calls=0;const {s,drain}=createApp(env,async()=>{calls++;return res(JSON.stringify(valid))});
 message(s,'1','I need a quotation for 10 extinguishers');await drain();
 message(s,'2','what ?');await drain();assert.equal(calls,0);assert.equal(s.get("SELECT value FROM customer_memory WHERE field_key='customerName'"),undefined);
 message(s,'4','nitin');await drain();
 assert.equal(calls,0);assert.equal(s.get("SELECT value FROM customer_memory WHERE field_key='customerName'").value,'nitin');
 assert.match(s.get("SELECT body FROM messages WHERE direction='out' ORDER BY rowid DESC LIMIT 1").body,/area/);message(s,'5','Powai');await drain();assert.equal(s.get("SELECT value FROM customer_memory WHERE field_key='siteLocation'").value,'Powai');assert.equal(calls,0);s.db.close();
});
test('startup redacts obsolete raw drafts before they can be claimed',()=>{
 const root=mkdtempSync(join(tmpdir(),'nx-safe-')),path=join(root,'test.sqlite'),e={...env,DB_PATH:path};
 const prior=openStore(path,env.ADMIN_TOKEN);const id=intake(prior,{channel:'qr',external:'12345678@lid',id:'1',body:'Hi'});
 prior.run("INSERT INTO messages(id,contact,direction,body,state,created,origin,reply_to) VALUES('bad','qr:12345678@lid','out','Here is a thinking process: private data','pending',?,'llm_unstructured',?)",new Date().toISOString(),id);prior.db.close();
 const {s}=createApp(e);const m=s.get("SELECT * FROM messages WHERE id='bad'");assert.equal(m.state,'blocked_output');assert.doesNotMatch(m.body,/private data/);s.db.close();rmSync(root,{recursive:true,force:true});
});
test('lab replay creates isolated session, explicit test input, human review and quality analytics',async t=>{
 const {app,s,drain}=createApp(env,async()=>res(JSON.stringify(valid)));
 intake(s,{channel:'qr',external:'12345678@lid',id:'original',body:'I need a quotation for 10 extinguishers'});await drain();
 const original=s.all("SELECT * FROM messages WHERE contact='qr:12345678@lid'");
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>{server.close();s.db.close()});
 const base='http://127.0.0.1:'+server.address().port+'/api';const api=(p,m='GET',b)=>fetch(base+p,{method:m,headers:{Authorization:'Bearer '+env.ADMIN_TOKEN,'Content-Type':'application/json'},body:b===undefined?undefined:JSON.stringify(b)});
 assert.equal((await api('/lab','POST',{source:'qr:12345678@lid'})).status,400);
 const lab=await (await api('/lab','POST',{label:'Quote replay',source:'qr:12345678@lid',confirm:true})).json();
 let d=await (await api('/lab/'+lab.id)).json();assert.equal(d.transcript.length,1);assert.equal(d.messages.length,0);
 await api('/sandbox','POST',{external:lab.id,body:d.transcript[0].body,async:true});await drain();
 d=await (await api('/lab/'+lab.id)).json();const reply=d.messages.find(m=>m.direction==='out');assert.equal(reply.state,'simulated');
 assert.equal((await api('/lab/'+lab.id+'/review','POST',{messageId:reply.id,verdict:'pass',expected:'Record enquiry',notes:'Correct'})).status,200);
 assert.deepEqual(s.all("SELECT * FROM messages WHERE contact='qr:12345678@lid'"),original);
 const q=await (await api('/quality?scope=sandbox')).json();assert.equal(q.stats.local,1);assert.equal(q.reviewCounts[0].n,1);
});
test('FreeLLM auto stays auto, requests JSON mode, and ignores separate reasoning content',async()=>{
 let payload;
 const {s,drain}=createApp(env,async(_u,o)=>{payload=JSON.parse(o.body);return Response.json({model:'served-chat',choices:[{finish_reason:'stop',message:{content:JSON.stringify(valid),reasoning_content:'internal provider reasoning'}}]},{headers:{'x-routed-via':'fixture/served-chat'}})});
 message(s,'1','Could you explain your process?');await drain();assert.equal(payload.model,'auto');assert.equal(payload.response_format.type,'json_object');
 const out=s.get("SELECT body FROM messages WHERE direction='out'");assert.equal(out.body,valid.reply);assert.equal(s.get('SELECT model FROM ai_runs').model,'served-chat');assert.doesNotMatch(JSON.stringify(s.all('SELECT * FROM messages')),/internal provider reasoning/);s.db.close();
});
