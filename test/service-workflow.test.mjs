import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {intake} from '../server/core.mjs';
import {saveManual,syncWebsite} from '../server/knowledge.mjs';
const env={ADMIN_TOKEN:'workflow-test-only-token',DB_PATH:':memory:',LLM_BASE_URL:'http://fixture.invalid/v1',LLM_MODEL:'auto',LIVE_SEND:'false',QR_ENABLED:'true'};
const valid={action:'reply',intent:'other',reply:'Could you clarify?',details:{}};
const answer=()=>Response.json({model:'fixture',choices:[{finish_reason:'stop',message:{content:JSON.stringify(valid)}}]});
const inq=(s,id,body,external='sample')=>intake(s,{channel:'sandbox',external,id,body});
const last=s=>s.get("SELECT * FROM messages WHERE direction='out' ORDER BY rowid DESC LIMIT 1");
const fields=s=>Object.fromEntries(s.all("SELECT field_key,value FROM customer_memory WHERE contact='sandbox:sample'").map(x=>[x.field_key,x.value]));
test('approved company and service information answers the question offline; unapproved content excluded',async()=>{
 let calls=0;const {s,drain}=createApp(env,async()=>{calls++;return answer()});
 saveManual(s,{title:'Company overview',kind:'company',text:'Fixture company provides fire safety services.',approved:true});
 saveManual(s,{title:'Fire Alarm System',kind:'service',text:'Fixture alarm inspection and maintenance service.',approved:true});
 saveManual(s,{title:'Unapproved secret service',kind:'service',text:'Unverified fixture',approved:false});
 inq(s,'1','i want info about your website');await drain();
 assert.match(last(s).body,/Fixture company/);assert.match(last(s).body,/Fire Alarm System/);assert.doesNotMatch(last(s).body,/Unapproved/);
 assert.equal(calls,0);assert.equal(s.get('SELECT COUNT(*) n FROM leads').n,0);
 inq(s,'2','Tell me about Fire Alarm System');await drain();assert.match(last(s).body,/Fixture alarm inspection/);assert.equal(calls,0);s.db.close();
});
test('booking intake gathers name, service, site and scope; no appointment or order confirmation',async()=>{
 let calls=0;const {s,drain}=createApp(env,async()=>{calls++;return answer()});
 inq(s,'1','I want to book');await drain();assert.match(last(s).body,/name/);
 inq(s,'2','Asha');await drain();assert.match(last(s).body,/product or service/);
 inq(s,'3','fire alarm');await drain();assert.match(last(s).body,/area/);
 inq(s,'4','Powai');await drain();assert.match(last(s).body,/scope/);
 inq(s,'5','Need installation for a commercial building');await drain();
 assert.deepEqual(fields(s),{customerName:'Asha',service:'fire alarm',siteLocation:'Powai',requirement:'Need installation for a commercial building'});
 assert.match(last(s).body,/team can review/);assert.equal(calls,0);assert.equal(s.get('SELECT COUNT(*) n FROM leads').n,1);s.db.close();
});
test('location is not misidentified as customer name, and labelled rapid messages combine',async()=>{
 let calls=0;const {s,drain}=createApp(env,async()=>{calls++;return answer()});
 inq(s,'1','I need water spray');await drain();assert.match(last(s).body,/name/);
 inq(s,'2','from Andheri');await drain();assert.equal(fields(s).customerName,undefined);assert.equal(fields(s).siteLocation,'Andheri');assert.match(last(s).body,/name/);
 inq(s,'3','My name is Dev');await drain();assert.equal(fields(s).customerName,'Dev');
 inq(s,'4','I need a quotation for 10 extinguishers','other');inq(s,'5','My name is Mira','other');inq(s,'6','Site at Thane','other');await drain();
 assert.equal(s.get("SELECT value FROM customer_memory WHERE contact='sandbox:other' AND field_key='customerName'").value,'Mira');assert.equal(s.get("SELECT value FROM customer_memory WHERE contact='sandbox:other' AND field_key='siteLocation'").value,'Thane');assert.equal(calls,0);s.db.close();
});
test('rapid enquiry and contact question produce one grounded response',async()=>{
 let calls=0;const {s,drain}=createApp(env,async()=>{calls++;return answer()});
 saveManual(s,{title:'Company contact',kind:'company',text:'Fixture contact: help@example.invalid',approved:true});
 inq(s,'1','hii');inq(s,'2','I want water spray');inq(s,'3','in which number can I contact you?');await drain();
 assert.equal(s.get("SELECT COUNT(*) n FROM messages WHERE direction='out'").n,1);assert.match(last(s).body,/help@example.invalid/);assert.match(last(s).body,/water spray/);assert.equal(fields(s).service,'water spray');assert.equal(calls,0);s.db.close();
});
test('auto route accommodates reasoning allowance and retries unsupported JSON mode without accepting invalid text',async()=>{
 const calls=[];const {s,drain}=createApp(env,async(_u,o)=>{calls.push(JSON.parse(o.body));return calls.length===1?new Response('',{status:400}):answer()});
 inq(s,'1','Could you explain your process?');await drain();
 assert.equal(calls.length,2);assert.equal(calls[0].model,'auto');assert.equal(calls[0].max_tokens,1200);assert.ok(calls[0].response_format);assert.equal(calls[1].response_format,undefined);assert.equal(last(s).body,valid.reply);s.db.close();
});
test('website import collects contact and previously omitted paragraphs; no automatic approval',async()=>{
 const {s}=createApp(env);
 const result=await syncWebsite(s,async()=>new Response('<main><h2>Fire Alarm Systems</h2><p>We provide a fixture service description long enough to extract safely.</p><p>This separate paragraph contains more information about fixture business service and follow-up.</p></main><footer><a href="mailto:help@example.invalid">Contact</a></footer>',{headers:{'content-type':'text/html'}}),'https://fixture.example/');
 assert.equal(result.pages,1);assert.ok(s.get("SELECT id FROM knowledge WHERE title='Company contact'"));assert.ok(s.get("SELECT id FROM knowledge WHERE title='Website detail'"));assert.equal(s.get('SELECT COUNT(*) n FROM knowledge WHERE approved=1').n,0);s.db.close();
});
test('named replay sessions stay named after sending an isolated message',async t=>{
 const {app,s,drain}=createApp(env,async()=>answer());const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>{server.close();s.db.close()});
 const api=(path,body)=>fetch('http://127.0.0.1:'+server.address().port+'/api'+path,{method:'POST',headers:{Authorization:'Bearer '+env.ADMIN_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const session=await (await api('/lab',{label:'Alarm enquiry test'})).json();await api('/sandbox',{external:session.id,body:'Hello',async:true});await drain();assert.equal(s.get('SELECT name FROM contacts WHERE id=?',session.contact).name,'Alarm enquiry test');assert.equal(last(s).state,'simulated');
});
