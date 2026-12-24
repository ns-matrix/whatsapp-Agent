import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp as createNativeApp} from '../server/app.mjs';
const createApp=(...args)=>{const result=createNativeApp(...args);result.s.set('engineMode','llm');return result};
import {intake} from '../server/core.mjs';
import {saveRouting} from '../server/skills.mjs';
import {publicURL,syncWebsite,saveManual} from '../server/knowledge.mjs';
const env={ADMIN_TOKEN:'reliability-fixture-admin',DB_PATH:':memory:',LLM_BASE_URL:'http://mock.invalid/v1',LLM_MODEL:'primary',LIVE_SEND:'false',QR_ENABLED:'true'};
const answer=(model='primary')=>Response.json({model,choices:[{message:{content:JSON.stringify({action:'reply',reply:'Thanks, may I have your name?',intent:'service_enquiry',lead:true,details:{siteLocation:'Powai',service:'fire alarm'},summary:'Customer requested fire alarm in Powai.'})}}]});
const queue=(s,id,body,external='123456789@lid')=>intake(s,{channel:'qr',external,id,body});
const outs=s=>s.all("SELECT * FROM messages WHERE direction='out'");
test('rapid messages combine into one model turn and capture evidence across both',async()=>{
 const calls=[],{s,drain}=createApp(env,async(_u,o)=>{calls.push(JSON.parse(o.body));return answer()});
 queue(s,'1','I need fire alarm');queue(s,'2','Powai');await drain();
 assert.equal(calls.length,1);assert.equal(calls[0].messages.at(-1).content,'I need fire alarm\nPowai');assert.equal(outs(s).length,1);assert.equal(s.get("SELECT value FROM customer_memory WHERE field_key='siteLocation'").value,'Powai');s.db.close();
});
test('stale in-flight answer is discarded and recombined; other contacts run concurrently',async()=>{
 let release,started=0;const first=new Promise(r=>release=r),calls=[];
 const {s,drain}=createApp(env,async(_u,o)=>{const p=JSON.parse(o.body);calls.push(p);started++;if(started===1)await first;return answer()});
 queue(s,'1','I need fire alarm');const work=drain();await Promise.resolve();queue(s,'2','Powai');queue(s,'3','Hello','87654321@lid');await drain();
 assert.equal(started,2);assert.equal(outs(s).length,1);release();await work;assert.equal(outs(s).length,1);await drain();assert.equal(outs(s).length,2);assert.match(calls.at(-1).messages.at(-1).content,/fire alarm\nPowai/);s.db.close();
});
test('transient retry backs off and remains silent; exhausted attempts stay failed',async()=>{
 let calls=0;const {s,drain}=createApp(env,async()=>{calls++;return new Response('',{status:503})});
 queue(s,'1','Fire alarm');await drain();assert.equal(s.get("SELECT state FROM messages").state,'retry_wait');assert.equal(outs(s).length,0);await drain();assert.equal(calls,1);s.run('UPDATE messages SET retry_at=0');await drain();assert.equal(s.get("SELECT state FROM messages").state,'ai_failed');assert.equal(calls,2);assert.equal(outs(s).length,0);s.db.close();
});
test('race uses fastest valid structured model; invalid contender cannot win',async()=>{
 const models=[];const {s,drain}=createApp(env,async(_u,o)=>{const {model}=JSON.parse(o.body);models.push(model);return model==='primary'?Response.json({choices:[{message:{content:'invalid text'}}]}):answer(model)});
 saveRouting(s,{mode:'race',models:['fast','other'],timeout:20,retries:1,debounce:1500,contacts:3});queue(s,'1','Fire alarm');await drain();assert.equal(models.length,3);assert.equal(s.get("SELECT model FROM ai_runs").model,'fast');assert.equal(outs(s).length,1);s.db.close();
});
test('office lookup never infers company address from customer locality',async()=>{
 const {s,drain}=createApp(env,async()=>{throw Error('LLM should not guess an address')});
 queue(s,'1','What is your location?');await drain();queue(s,'2','at Andheri Powai?');await drain();assert.ok(outs(s).every(x=>/verified office address/.test(x.body)));
 saveManual(s,{title:'Office address',kind:'company',text:'Verified published address',approved:true});queue(s,'3','What is your office address?');await drain();assert.match(outs(s).at(-1).body,/Verified published address/);s.db.close();
});
test('public website import extracts address and requires approval',async()=>{
 assert.throws(()=>publicURL('https://127.0.0.1/'));assert.throws(()=>publicURL('https://foo.local/'));assert.throws(()=>publicURL('http://example.com/'));
 const {s}=createApp(env);const result=await syncWebsite(s,async()=>new Response('<main><h1>Fire alarm service</h1><p>Installation and testing of fire alarm systems for commercial facilities.</p></main><footer><address>Test office, Mumbai 400001</address></footer>',{headers:{'content-type':'text/html'}}),'https://example.com/');
 assert.equal(result.pages,1);const address=s.get("SELECT * FROM knowledge WHERE title='Published contact address'");assert.equal(address.approved,0);assert.match(address.text,/Mumbai 400001/);s.db.close();
});
