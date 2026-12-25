import {registerCompany} from './company.mjs';
import {registerCRM,crmTick,crmCanApprove} from './crm.mjs';
import {initLab,createSession,listSessions,session,reviewSession,quality} from './lab.mjs';
import {skills,saveSkill,routing,saveRouting} from './skills.mjs';
import {getFields,saveField,staffValue,noteSave,noteDelete,profile} from './memory.mjs';
import express from 'express';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { openStore, provider, validProvider, completeDetailed, listModels, providerError, parseBusiness, internalText, businessIntents, intake, processMessage, safeEqual, signature, now } from './core.mjs';
import { syncWebsite,saveManual } from './knowledge.mjs';
export function createApp(env=process.env,fetcher=fetch){
 if(!env.ADMIN_TOKEN||env.ADMIN_TOKEN.length<16)throw Error('ADMIN_TOKEN must contain at least 16 characters.');
 const s=openStore(env.DB_PATH||'data/hub.sqlite',env.CONFIG_SECRET||env.ADMIN_TOKEN);
 initLab(s);
 // Repair only the sandbox display name accidentally overwritten by earlier versions.
 s.run("UPDATE contacts SET name=(SELECT label FROM lab_sessions WHERE 'sandbox:'||id=contacts.id) WHERE channel='sandbox' AND name='Test customer' AND EXISTS(SELECT 1 FROM lab_sessions WHERE 'sandbox:'||id=contacts.id)");
 // One-way cleanup: old raw unstructured outputs must never be reviewed, replayed or delivered.
 const oldOutputs=s.all("SELECT m.id,m.body,m.state,m.origin,r.intent FROM messages m LEFT JOIN ai_runs r ON r.message_id=m.reply_to AND r.status='success' WHERE m.direction='out' AND m.origin IN ('llm','llm_unstructured')");
 let quarantined=0;
 for(const row of oldOutputs)if(row.origin==='llm_unstructured'||internalText(row.body)||(row.intent&&row.intent!=='personal_task'&&!businessIntents.has(row.intent))){
  const result=s.run("UPDATE messages SET body='[Blocked legacy model output — not a verified customer reply]',origin='blocked_output',state=CASE WHEN state IN ('sent','delivery_unknown','sending') THEN state ELSE 'blocked_output' END WHERE id=? AND origin<>'blocked_output'",row.id);quarantined+=result.changes;
 }
 for(const r of s.all("SELECT id,status,intent,summary,next_action FROM ai_runs WHERE status IN ('unstructured','success')")){
  if(r.status==='unstructured'||(r.intent!=='personal_task'&&!businessIntents.has(r.intent))||internalText(r.summary)||internalText(r.next_action))s.run("UPDATE ai_runs SET status='blocked',intent='unclassified',summary='',next_action='',error='Blocked legacy invalid final response' WHERE id=?",r.id);
 }
 if(quarantined)s.log('output.quarantine',quarantined+' legacy outputs redacted; sent messages cannot be recalled');
 const app=express();app.disable('x-powered-by');app.use(express.json({limit:'1mb',verify:(req,_res,buf)=>req.raw=buf}));
 app.use((_req,res,next)=>{res.set('X-Content-Type-Options','nosniff');res.set('Referrer-Policy','no-referrer');res.set('Cache-Control','no-store');next()});
 const live=env.LIVE_SEND==='true',telegramUsers=new Set((env.TELEGRAM_ALLOWED_USERS||'').split(',').map(x=>x.trim()).filter(Boolean));
 const qrLive=()=>env.QR_ENABLED==='true'&&s.setting('qrLive',live?'true':'false')==='true';
 let qrHeartbeat=0,qrStatus='offline';
 s.db.exec("CREATE TABLE IF NOT EXISTS wa_delivery_events(provider_id TEXT PRIMARY KEY,status TEXT NOT NULL,ts INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS message_provider_id ON messages(provider_id)");
 const applyStatus=(id,status,ts)=>{
  if(typeof id!=='string'||id.length>300||!['sent','delivered','read','failed'].includes(status)||!Number.isFinite(ts)||ts<=0)return;
  s.run("INSERT INTO wa_delivery_events VALUES(?,?,?) ON CONFLICT(provider_id) DO UPDATE SET status=excluded.status,ts=excluded.ts WHERE CASE excluded.status WHEN 'read' THEN 4 WHEN 'delivered' THEN 3 WHEN 'failed' THEN 2 ELSE 1 END > CASE wa_delivery_events.status WHEN 'read' THEN 4 WHEN 'delivered' THEN 3 WHEN 'failed' THEN 2 ELSE 1 END OR (excluded.status=wa_delivery_events.status AND excluded.ts>wa_delivery_events.ts)",id,status,ts);
  const e=s.get('SELECT * FROM wa_delivery_events WHERE provider_id=?',id);
  s.run("UPDATE messages SET delivery_status=?,delivery_updated=? WHERE provider_id=? AND direction='out'",e.status,e.ts,id);
 };
 const pending=()=>s.all("SELECT m.*,c.channel,c.external,c.mode FROM messages m JOIN contacts c ON c.id=m.contact WHERE m.state='pending' AND m.direction='out' ORDER BY m.rowid LIMIT 50");
 const delivery=async(m)=>{
  if(m.channel==='sandbox'||!(m.channel==='qr'?qrLive():live)){s.run("UPDATE messages SET state='simulated' WHERE id=? AND state='pending'",m.id);return;}
  if(m.channel==='qr')return;
  if(m.channel==='wa'){
   const last=s.get("SELECT MAX(created) last FROM messages WHERE contact=? AND direction='in'",m.contact)?.last;
   if(!last||Date.now()-new Date(last).getTime()>=86400000){s.run("UPDATE messages SET state='expired' WHERE id=?",m.id);return;}
  }
  if(m.channel==='telegram'&&!telegramUsers.has(m.external)){s.run("UPDATE messages SET state='blocked' WHERE id=?",m.id);return;}
  const claimed=s.run("UPDATE messages SET state='sending' WHERE id=? AND state='pending'",m.id);if(!claimed.changes)return;
  try{
   let url,headers={'Content-Type':'application/json'},body;
   if(m.channel==='wa'){
    if(!env.WA_TOKEN||!env.WA_PHONE_ID||!/^v\d+\.\d+$/.test(env.WA_GRAPH_VERSION||''))throw Error('WhatsApp not configured');
    url='https://graph.facebook.com/'+env.WA_GRAPH_VERSION+'/'+encodeURIComponent(env.WA_PHONE_ID)+'/messages';headers.Authorization='Bearer '+env.WA_TOKEN;
    body={messaging_product:'whatsapp',to:m.external,type:'text',text:{body:m.body}};
   }else if(m.channel==='telegram'){
    if(!env.TELEGRAM_TOKEN)throw Error('Telegram not configured');
    url='https://api.telegram.org/bot'+env.TELEGRAM_TOKEN+'/sendMessage';body={chat_id:m.external,text:m.body};
   }else throw Error('Unknown channel');
   const r=await fetcher(url,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(15000),redirect:'error'});
   if(!r.ok)throw Error('Delivery failed');
   if(m.channel==='wa'){
    const payload=await r.json();const providerId=payload.messages?.[0]?.id;
    if(typeof providerId!=='string'||!providerId)throw Error('Missing provider message ID');
    s.run("UPDATE messages SET state='sent',provider_id=?,delivery_status='accepted' WHERE id=?",providerId,m.id);
    const e=s.get('SELECT * FROM wa_delivery_events WHERE provider_id=?',providerId);if(e)applyStatus(providerId,e.status,e.ts);
   }else s.run("UPDATE messages SET state='sent' WHERE id=?",m.id);
   s.log('reply.sent',m.channel);
  }catch{s.run("UPDATE messages SET state='delivery_unknown' WHERE id=?",m.id);s.log('delivery.error',m.channel+' — check provider before retry');}
 };
 const active=new Map();
 async function deliverPending(){const groups=new Map();for(const row of pending()){if(!groups.has(row.contact))groups.set(row.contact,[]);groups.get(row.contact).push(row)}const lists=[...groups.values()];for(let i=0;i<lists.length;i+=4)await Promise.all(lists.slice(i,i+4).map(async rows=>{for(const row of rows)await delivery(row)}));}

 let delivering=false,lastCRMTick=0;
 async function drain({force=true}={}){
  if(force||Date.now()-lastCRMTick>=5000){crmTick(s);lastCRMTick=Date.now();}
  const cfg=routing(s),jobs=[];
  const groups=s.all("SELECT contact,MAX(received_ms) latest,MAX(retry_at) due,MIN(rowid) seq FROM messages WHERE state IN ('queued','retry_queued','retry_wait') GROUP BY contact ORDER BY seq LIMIT 100");
  for(const group of groups){
   if(active.size>=cfg.contacts)break;
   if(active.has(group.contact)||group.due>Date.now()||(!force&&Date.now()-group.latest<cfg.debounce))continue;
   const rows=s.all("SELECT id,state FROM messages WHERE contact=? AND state IN ('queued','retry_queued','retry_wait') ORDER BY rowid",group.contact);
   const manual=rows.find(x=>x.state==='retry_queued'),batch=manual?rows.filter(x=>x.state==='retry_queued'):rows.filter(x=>x.state!=='retry_queued');
   if(!batch.length)continue;
   const id=batch.at(-1).id;
   const job=processMessage(s,id,env,fetcher,{batchIds:batch.map(x=>x.id)}).catch(()=>{for(const row of batch)s.run("UPDATE messages SET state='ai_failed' WHERE id=? AND state='processing'",row.id);s.log('queue.error','Processing failed; no reply sent');}).finally(()=>active.delete(group.contact));
   active.set(group.contact,job);jobs.push(job);
  }
  if(!delivering){delivering=true;try{await deliverPending();}finally{delivering=false}}
  await Promise.allSettled(jobs);
  if(!delivering){delivering=true;try{await deliverPending();}finally{delivering=false}}
 }
 // Interrupted jobs are flagged for review rather than blindly re-sending.
 s.run("UPDATE messages SET state='interrupted' WHERE state='processing'");
 s.run("UPDATE messages SET state='delivery_unknown' WHERE state='sending'");
 const auth=(req,res,next)=>safeEqual(req.get('authorization'),'Bearer '+env.ADMIN_TOKEN)?next():res.status(401).json({error:'Admin authentication required'});
 app.get('/health',(_q,r)=>r.json({ok:true,liveSend:live||qrLive()}));
 app.get('/webhooks/whatsapp',(q,r)=>{
  if(env.WA_VERIFY_TOKEN&&q.query['hub.mode']==='subscribe'&&safeEqual(q.query['hub.verify_token'],env.WA_VERIFY_TOKEN))return r.type('text').send(String(q.query['hub.challenge']??''));
  r.sendStatus(403);
 });
 app.post('/webhooks/whatsapp',(q,r)=>{
  if(!env.WA_APP_SECRET||!safeEqual(q.get('x-hub-signature-256'),signature(env.WA_APP_SECRET,q.raw??Buffer.alloc(0))))return r.sendStatus(403);
  if(q.body.object!=='whatsapp_business_account')return r.sendStatus(400);
  for(const entry of q.body.entry||[])for(const change of entry.changes||[]){
   const v=change.value;if(!env.WA_PHONE_ID||String(v?.metadata?.phone_number_id)!==env.WA_PHONE_ID)continue;
   for(const st of v.statuses||[])applyStatus(st.id,st.status,Number(st.timestamp)*1000);
   for(const m of v.messages||[]){
    if(!/^\d{6,20}$/.test(m.from)||!m.id)continue;
    const ts=Number(m.timestamp)*1000; const created=Number.isFinite(ts)&&ts>0&&ts<=Date.now()?new Date(ts).toISOString():now();
    const name=v.contacts?.find(c=>c.wa_id===m.from)?.profile?.name;
    intake(s,{channel:'wa',external:m.from,name,id:m.id,body:m.type==='text'?m.text?.body||'[empty message]':'[Unsupported attachment: '+String(m.type)+']',created});
   }
  }r.sendStatus(200);
 });
 app.post('/webhooks/telegram',(q,r)=>{
  if(!env.TELEGRAM_WEBHOOK_SECRET||!safeEqual(q.get('x-telegram-bot-api-secret-token'),env.TELEGRAM_WEBHOOK_SECRET))return r.sendStatus(403);
  const m=q.body.message;const uid=String(m?.from?.id??'');
  if(m?.chat?.type==='private'&&telegramUsers.has(uid)&&m.text&&q.body.update_id!=null)intake(s,{channel:'telegram',external:uid,id:String(q.body.update_id),body:m.text,name:m.from.first_name});
  r.sendStatus(200);
 });
 app.use('/api',auth);
 registerCRM(app,s,internalText);registerCompany(app,s);
 app.get('/api/lab',(_q,r)=>r.json({sessions:listSessions(s)}));
 app.post('/api/lab',(q,r)=>{try{r.status(201).json(createSession(s,q.body))}catch(e){r.status(400).json({error:e.message})}});
 app.get('/api/lab/:id',(q,r)=>{try{r.json(session(s,q.params.id))}catch(e){r.status(404).json({error:e.message})}});
 app.post('/api/lab/:id/review',(q,r)=>{try{r.json(reviewSession(s,q.params.id,q.body))}catch(e){r.status(400).json({error:e.message})}});
 app.get('/api/quality',(q,r)=>r.json(quality(s,String(q.query.scope||'all'),Number(q.query.days)||7)));
 app.get('/api/performance',(_q,r)=>{
  const stats=values=>{const n=values.filter(x=>Number.isFinite(x)&&x>=0).sort((a,b)=>a-b);return {count:n.length,p50:n.length?n[Math.ceil(n.length*.5)-1]:null,p95:n.length?n[Math.ceil(n.length*.95)-1]:null};};
  const model=s.all("SELECT latency_ms FROM ai_runs WHERE status='success' AND latency_ms IS NOT NULL ORDER BY rowid DESC LIMIT 500").map(x=>x.latency_ms);
  const generated=s.all("SELECT m.created, i.received_ms FROM messages m JOIN messages i ON i.id=m.reply_to WHERE m.direction='out' AND i.received_ms>0 AND m.origin IN ('llm','skill','rule','llm_unstructured') AND m.state NOT IN ('superseded','rejected') ORDER BY m.rowid DESC LIMIT 500").map(x=>Date.parse(x.created)-x.received_ms);
  const local=s.get("SELECT COUNT(*) n FROM ai_runs WHERE status='rule'").n;
  const queue=s.all("SELECT state,COUNT(*) n FROM messages WHERE direction='in' AND state IN ('queued','processing','retry_wait','ai_failed') GROUP BY state");
  r.json({model:stats(model),generated:stats(generated),local,queue,active:active.size});
 });
 app.get('/api/skills',(_q,r)=>r.json({skills:skills(s),routing:routing(s)}));
 app.put('/api/skills/:id',(q,r)=>{try{saveSkill(s,q.params.id,q.body);r.json({ok:true});}catch(e){r.status(400).json({error:e.message});}});
 app.post('/api/skills',(q,r)=>{try{const id=randomUUID();saveSkill(s,id,q.body);r.json({id});}catch(e){r.status(400).json({error:e.message});}});
 app.put('/api/routing',(q,r)=>{try{saveRouting(s,q.body);r.json({ok:true});}catch(e){r.status(400).json({error:e.message});}});
 app.get('/api/state',(_q,r)=>{
  const p=provider(s,env);r.json({live:live||qrLive(),qrLive:qrLive(),qrStatus:Date.now()-qrHeartbeat<18000?qrStatus:'offline',knowledgeLastSync:s.setting('knowledgeLastSync'),replyMode:s.setting('replyMode','review'),provider:{baseURL:p.baseURL,model:p.model,hasKey:!!p.apiKey,configError:p.configError,lastTest:s.setting('providerLastTest','')},aiRuns:s.all('SELECT * FROM ai_runs ORDER BY rowid DESC LIMIT 1500'),aiStats:s.get("SELECT COUNT(*) total,SUM(CASE WHEN status='success' THEN 1 ELSE 0 END) success,SUM(CASE WHEN status IN ('failed','blocked') THEN 1 ELSE 0 END) failed,SUM(CASE WHEN status='skipped' THEN 1 ELSE 0 END) skipped,ROUND(AVG(CASE WHEN status='success' THEN latency_ms END)) avgLatency,SUM(CASE WHEN status='rule' THEN 1 ELSE 0 END) local,SUM(CASE WHEN status='blocked' OR (status='failed' AND error LIKE 'Blocked:%') THEN 1 ELSE 0 END) blocked FROM ai_runs"),channels:{wa:!!(env.WA_TOKEN&&env.WA_PHONE_ID&&env.WA_APP_SECRET&&env.WA_VERIFY_TOKEN&&env.WA_GRAPH_VERSION),telegram:!!(env.TELEGRAM_TOKEN&&env.TELEGRAM_WEBHOOK_SECRET&&telegramUsers.size),qr:env.QR_ENABLED==='true'},contacts:s.all('SELECT * FROM contacts ORDER BY updated DESC LIMIT 200'),messages:s.all('SELECT * FROM messages ORDER BY rowid DESC LIMIT 1000').reverse(),leads:s.all('SELECT l.*,c.name,c.external,c.channel FROM leads l JOIN contacts c ON c.id=l.contact ORDER BY l.updated DESC LIMIT 200'),knowledge:s.all('SELECT * FROM knowledge ORDER BY url LIMIT 500'),logs:s.all('SELECT * FROM logs ORDER BY id DESC LIMIT 100')});
 });
 app.put('/api/provider',(q,r)=>{
  try{const url=validProvider(q.body.baseURL,q.body.model);s.set('baseURL',url);s.set('model',q.body.model);if(q.body.apiKey!==undefined)s.set('apiKey',s.seal(String(q.body.apiKey)));s.set('providerLastTest','');s.log('provider.updated');r.json({ok:true});}catch(e){r.status(400).json({error:e.message});}
 });
 app.post('/api/provider/test',async(_q,r)=>{
  try{const result=await completeDetailed(provider(s,env),[{role:'user',content:'Reply with OK.'}],fetcher);const summary={ok:true,model:result.model,latency:result.latency,at:now()};s.set('providerLastTest',JSON.stringify(summary));s.log('llm.test','Success · '+result.latency+' ms');r.json({...result,answer:'Provider connection verified'});}
  catch(e){const err=providerError(e);s.set('providerLastTest',JSON.stringify({ok:false,error:err.message,at:now()}));s.log('llm.test_failed',err.message);r.status(502).json({error:err.message,code:err.code});}
 });
 let benchmarking=false;
 app.post('/api/provider/benchmark',async(_q,r)=>{
  if(benchmarking)return r.status(409).json({error:'Benchmark already running'});
  benchmarking=true;
  try{
   const p=provider(s,env),cfg=routing(s),models=[...new Set([p.model,...cfg.models])].filter(Boolean).slice(0,3);
   if(!models.length)return r.status(400).json({error:'Configure a model first'});
   const results=await Promise.all(models.map(async model=>{
    const start=Date.now();
    try{
     const response=await completeDetailed({...p,model},[{role:'system',content:'You are a disclosed AI assistant for a fire safety company. Approved facts: quotations require staff review; no price or availability is guaranteed. Reply in compact JSON with action, reply, intent, lead, details, summary, next_action. Use only explicitly provided facts and ask one missing detail.'},{role:'user',content:'Hello. I need a quotation for 10 fire extinguishers for our office in Powai. Can your team contact me?'}],fetcher,{timeout:Math.min(cfg.budget,cfg.timeout)*1000,maxTokens:/^auto(?::|$)/i.test(model)?Math.max(cfg.output,1200):cfg.output,jsonMode:cfg.jsonMode==='on'||(cfg.jsonMode==='auto'&&/^auto(?::|$)/i.test(model))});
     const parsed=parseBusiness(response.answer);
     const valid=parsed.structured;
     return {model,actualModel:response.model,ok:!!valid,latency:response.latency,inputTokens:response.inputTokens,outputTokens:response.outputTokens,error:valid?'':'Response did not meet benchmark JSON shape'};
    }catch(e){return {model,ok:false,latency:Date.now()-start,error:e instanceof SyntaxError?'Invalid JSON':providerError(e).message};}
   }));
   s.log('llm.benchmark',results.length+' synthetic model checks');r.json({results});
  }finally{benchmarking=false;}
 });
 app.get('/api/provider/models',async(_q,r)=>{try{r.json({models:await listModels(provider(s,env),fetcher)});}catch(e){const err=providerError(e);r.status(502).json({error:err.message,code:err.code});}});
 app.post('/api/retry/:id',(q,r)=>{
  const m=s.get("SELECT m.*,c.mode FROM messages m JOIN contacts c ON c.id=m.contact WHERE m.id=? AND direction='in' AND state IN ('ai_failed','interrupted')",q.params.id);
  if(!m)return r.status(409).json({error:'Only failed or interrupted inbound messages can be retried'});
  if(routing(s).engine==='hybrid'&&s.get("SELECT id FROM messages WHERE contact=? AND direction='in' AND rowid>(SELECT MAX(rowid) FROM messages WHERE contact=? AND (id=? OR (batch_id<>'' AND batch_id=?))) LIMIT 1",m.contact,m.contact,m.id,m.batch_id))return r.status(409).json({error:'A newer customer message exists. Continue the current conversation instead.'});
  if(m.mode==='human')return r.status(409).json({error:'Resume AI before retrying this conversation'});
  if(m.batch_id)s.run("UPDATE messages SET state='retry_queued',retry_at=0 WHERE contact=? AND batch_id=? AND state IN ('ai_failed','interrupted')",m.contact,m.batch_id);else s.run("UPDATE messages SET state='retry_queued',retry_at=0 WHERE id=?",m.id);s.log('llm.retry','Retry queued as review draft');r.json({ok:true});
 });
 // Dedicated customer memory endpoints; business-only, authenticated and scoped to the exact contact ID.
 const memoryAction=(fn)=>(q,r)=>{try{r.json(fn(q));}catch(e){r.status(400).json({error:e.message});}};
 app.get('/api/memory/fields',(_q,r)=>r.json({fields:getFields(s)}));
 app.post('/api/memory/fields',memoryAction(q=>({key:saveField(s,q.body)})));
 app.put('/api/memory/fields/:key',memoryAction(q=>({key:saveField(s,q.body,q.params.key)})));
 app.get('/api/memory/contact/:id',memoryAction(q=>profile(s,q.params.id,{before:Number(q.query.before)||null,limit:Number(q.query.limit)||60})));
 app.put('/api/memory/contact/:id/field/:key',memoryAction(q=>{staffValue(s,q.params.id,q.params.key,q.body);return {ok:true};}));
 app.post('/api/memory/contact/:id/notes',memoryAction(q=>({id:noteSave(s,q.params.id,q.body)})));
 app.put('/api/memory/contact/:id/notes/:note',memoryAction(q=>({id:noteSave(s,q.params.id,q.body,q.params.note)})));
 app.delete('/api/memory/contact/:id/notes/:note',memoryAction(q=>{noteDelete(s,q.params.id,q.params.note);return {ok:true};}));
 app.get('/api/reports',(_q,r)=>{
  const reports=s.all(`SELECT c.id,c.name,c.external,c.channel,c.mode,c.updated,l.state lead_state,l.requirement,l.details,
   (SELECT COUNT(*) FROM messages WHERE contact=c.id AND direction='in') incoming,
   (SELECT COUNT(*) FROM messages WHERE contact=c.id AND direction='out') outgoing,
   (SELECT COUNT(*) FROM messages WHERE contact=c.id AND direction='out' AND state='sent') sent,
   (SELECT COUNT(*) FROM messages WHERE contact=c.id AND state IN ('ai_failed','interrupted')) unresolved,
   (SELECT COUNT(*) FROM ai_runs WHERE contact=c.id AND status='success') llm_success,
   (SELECT COUNT(*) FROM ai_runs WHERE contact=c.id AND status IN ('failed','blocked')) llm_failed
   FROM contacts c LEFT JOIN leads l ON c.id=l.contact WHERE c.channel<>'telegram' ORDER BY c.updated DESC LIMIT 1000`).map(c=>({...c,latest:s.get("SELECT status,model,intent,language,summary,next_action,error,created FROM ai_runs WHERE contact=? ORDER BY rowid DESC LIMIT 1",c.id)||null,latestAnalysis:s.get("SELECT intent,language,summary,next_action,created FROM ai_runs WHERE contact=? AND status IN ('success','rule') ORDER BY rowid DESC LIMIT 1",c.id)||null}));
  r.json({reports:reports.map(c=>{const p=profile(s,c.id,{includeHistory:false});return {...c,memoryStage:p.stage,completed:p.completed,required:p.required,memoryFields:p.fields.filter(f=>f.enabled&&f.memory?.value).map(f=>({key:f.key,label:f.label,value:f.memory.value,source:f.memory.source})),memorySummary:p.summary,memoryNextAction:p.nextAction}}),generated:now()});
 });
 app.put('/api/qr/live',(q,r)=>{
  if(env.QR_ENABLED!=='true'||typeof q.body.enabled!=='boolean')return r.status(400).json({error:'Enable QR in the .env file first'});
  if(q.body.enabled&&q.body.confirm!==true)return r.status(400).json({error:'Explicit confirmation is required'});
  if(q.body.enabled&&!(qrStatus==='ready'&&Date.now()-qrHeartbeat<18000))return r.status(409).json({error:'QR adapter is not connected'});
  s.run("UPDATE messages SET state='simulated' WHERE state='pending' AND contact IN (SELECT id FROM contacts WHERE channel='qr')");
  s.set('qrLive',q.body.enabled?'true':'false');s.log('qr.live',q.body.enabled?'enabled':'disabled');r.json({ok:true});
 });
 app.put('/api/mode',(q,r)=>{if(!['review','auto'].includes(q.body.mode))return r.sendStatus(400);s.set('replyMode',q.body.mode);s.log('reply.mode',q.body.mode);r.json({ok:true});});
 app.post('/api/sandbox',async(q,r)=>{if(typeof q.body.body!=='string'||!q.body.body.trim())return r.sendStatus(400);const external=String(q.body.external||'test-customer').slice(0,100);const id=intake(s,{channel:'sandbox',external,id:randomUUID(),name:s.get('SELECT label FROM lab_sessions WHERE id=?',external)?.label|| (external==='test-customer'?'Test customer':external),body:q.body.body});if(q.body.async!==true)await drain();r.status(q.body.async===true?202:200).json({id,contact:'sandbox:'+external});});
 app.put('/api/contacts/:id',(q,r)=>{if(!['human','auto'].includes(q.body.mode))return r.sendStatus(400);if(!s.run('UPDATE contacts SET mode=? WHERE id=?',q.body.mode,q.params.id).changes)return r.sendStatus(404);if(q.body.mode==='human')s.run("UPDATE messages SET state='review' WHERE contact=? AND state='pending'",q.params.id);s.log('contact.mode',q.body.mode);r.json({ok:true});});
 app.post('/api/reply/:id',(q,r)=>{
  const c=s.get('SELECT * FROM contacts WHERE id=?',q.params.id);if(!c)return r.sendStatus(404);
  if(typeof q.body.body!=='string'||!q.body.body.trim()||q.body.body.length>3500)return r.sendStatus(400);
  const quote=q.body.quoteId?s.get('SELECT * FROM messages WHERE id=? AND contact=?',String(q.body.quoteId),c.id):null;if(q.body.quoteId&&(!quote||c.channel!=='qr'||!quote.provider_id))return r.status(400).json({error:'Choose a delivered WhatsApp message from this chat.'});s.run('INSERT INTO messages(id,contact,direction,body,state,created,origin,quote_id,quote_text) VALUES(?,?,?,?,?,?,?,?,?)',randomUUID(),c.id,'out',q.body.body,'pending',now(),'manual',quote?.provider_id||'',quote?.body.slice(0,500)||'');s.log('manual.reply',c.channel);r.json({ok:true});
 });
 app.post('/api/review/:id',(q,r)=>{
  if(!['approve','reject'].includes(q.body.action))return r.sendStatus(400);
  const m=s.get("SELECT * FROM messages WHERE id=? AND direction='out' AND state='review'",q.params.id);if(!m)return r.sendStatus(404);
  if(q.body.action==='approve'&&!crmCanApprove(s,m.id))return r.status(409).json({error:'Customer consent has been withdrawn.'});
  const body=q.body.body??m.body;if(typeof body!=='string'||!body.trim()||body.length>3500||internalText(body))return r.status(400).json({error:'Enter a clean customer-facing reply.'});
  s.run('UPDATE messages SET state=?,body=? WHERE id=?',q.body.action==='approve'?'pending':'rejected',body,m.id);s.log('reply.review',q.body.action);r.json({ok:true});
 });
 app.put('/api/leads/:id/details',(q,r)=>{
  const row=s.get('SELECT details FROM leads WHERE contact=?',q.params.id);if(!row)return r.sendStatus(404);
  for(const k of ['customerName','company','siteLocation','service','requirement','quantity','preferredTime'])if(typeof q.body[k]==='string')staffValue(s,q.params.id,k,{value:q.body[k].slice(0,500),locked:true});r.json({ok:true});
 });
 app.put('/api/leads/:id',(q,r)=>{if(!['new','contacted','qualified','closed'].includes(q.body.state))return r.sendStatus(400);if(!s.run('UPDATE leads SET state=?,updated=? WHERE contact=?',q.body.state,now(),q.params.id).changes)return r.sendStatus(404);r.json({ok:true});});
 let syncing=false;async function runSync(url){if(syncing)throw Error('Website sync already running');syncing=true;try{return await syncWebsite(s,fetcher,url);}finally{syncing=false;}}
 app.post('/api/knowledge/sync',async(q,r)=>{try{r.json(await runSync(q.body?.url||undefined));}catch(e){r.status(409).json({error:e.message});}});
 app.post('/api/knowledge/manual',(q,r)=>{try{r.json({id:saveManual(s,q.body)});}catch(e){r.status(400).json({error:e.message});}});
 app.put('/api/knowledge/manual/:id',(q,r)=>{try{r.json({id:saveManual(s,q.body,q.params.id)});}catch(e){r.status(400).json({error:e.message});}});
 app.delete('/api/knowledge/manual/:id',(q,r)=>{if(!s.run("DELETE FROM knowledge WHERE id=? AND id LIKE 'manual-%'",q.params.id).changes)return r.sendStatus(404);r.json({ok:true});});
 app.post('/api/knowledge/approve-website',(q,r)=>{if(q.body.confirm!==true)return r.sendStatus(400);const result=s.run("UPDATE knowledge SET approved=1 WHERE url LIKE 'https://karmafireprotection.com/%' OR url LIKE 'https://www.karmafireprotection.com/%'");s.log('knowledge.bulk_approved',String(result.changes));r.json({count:result.changes});});
 app.put('/api/knowledge/:id',(q,r)=>{if(typeof q.body.approved!=='boolean')return r.sendStatus(400);if(!s.run('UPDATE knowledge SET approved=? WHERE id=?',q.body.approved?1:0,q.params.id).changes)return r.sendStatus(404);r.json({ok:true});});
 // Optional isolated QR worker; only authorized operator can register the bridge.
 app.post('/api/qr/heartbeat',(q,r)=>{if(env.QR_ENABLED!=='true')return r.sendStatus(403);qrHeartbeat=Date.now();qrStatus=['ready','pairing','connecting','offline'].includes(q.body.status)?q.body.status:'offline';r.json({live:qrLive()});});
 const qrMeta=b=>{const lat=Number(b.lat),lng=Number(b.lng),point=b.lat!=null&&b.lng!=null&&Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180;return {type:typeof b.type==='string'?b.type.slice(0,40):'chat',quoteId:typeof b.quoteId==='string'?b.quoteId.slice(0,300):'',quoteText:typeof b.quoteText==='string'?b.quoteText.slice(0,500):'',lat:point?lat:null,lng:point?lng:null}};
 const qrCreated=b=>Number.isFinite(b.timestamp)&&b.timestamp>0&&b.timestamp*1000<=Date.now()+60000?new Date(b.timestamp*1000).toISOString():now();
 const qrValid=b=>typeof b.id==='string'&&b.id.length>0&&b.id.length<=300&&/^\d+@(?:c\.us|lid)$/.test(b.external)&&typeof b.body==='string'&&b.body.trim()&&b.body.length<=8000;
 app.post('/api/qr/inbound',(q,r)=>{if(env.QR_ENABLED!=='true')return r.sendStatus(403);if(!qrValid(q.body))return r.sendStatus(400);const {id,external,body,name}=q.body;intake(s,{channel:'qr',id,external,body,name,created:qrCreated(q.body),meta:qrMeta(q.body)});r.json({ok:true});});
 app.post('/api/qr/outbound',(q,r)=>{if(env.QR_ENABLED!=='true')return r.sendStatus(403);if(!qrValid(q.body))return r.sendStatus(400);const b=q.body,cid='qr:'+b.external;if(s.get("SELECT id FROM messages WHERE provider_id=? AND contact=? AND direction='out'",b.id,cid))return r.json({ok:true});const meta=qrMeta(b);
  s.run("INSERT INTO contacts(id,channel,external,name,mode,updated) VALUES(?,'qr',?,?,'human',?) ON CONFLICT(id) DO UPDATE SET updated=excluded.updated,mode='human'",cid,b.external,typeof b.name==='string'?b.name.slice(0,100):null,qrCreated(b));
  s.run("INSERT OR IGNORE INTO messages(id,contact,direction,body,state,created,origin,provider_id,quote_id,quote_text,message_type,delivery_status) VALUES(?,?,'out',?,'sent',?,'phone',?,?,?,?, 'accepted')",'qr-phone:'+b.id,cid,b.body,qrCreated(b),b.id,meta.quoteId,meta.quoteText,meta.type);
  s.run("UPDATE messages SET state='review' WHERE contact=? AND state='pending' AND origin<>'manual'",cid);s.log('qr.phone_message','Manual phone reply synced; automation paused');const e=s.get('SELECT * FROM wa_delivery_events WHERE provider_id=?',b.id);if(e)applyStatus(b.id,e.status,e.ts);r.json({ok:true});});
 app.post('/api/qr/claim',(_q,r)=>{if(env.QR_ENABLED!=='true'||!qrLive())return r.sendStatus(403);const row=s.get("SELECT m.*,c.external FROM messages m JOIN contacts c ON c.id=m.contact WHERE m.state='pending' AND m.direction='out' AND c.channel='qr' ORDER BY m.rowid LIMIT 1");if(!row)return r.json(null);s.run("UPDATE messages SET state='sending' WHERE id=?",row.id);r.json({id:row.id,to:row.external,body:row.body,quoteId:row.quote_id||undefined});});
 app.post('/api/qr/result',(q,r)=>{if(env.QR_ENABLED!=='true')return r.sendStatus(403);const id=typeof q.body.providerId==='string'&&q.body.providerId.length<=300?q.body.providerId:'';s.run("UPDATE messages SET state=?,provider_id=?,delivery_status=? WHERE id=? AND state='sending' AND contact IN (SELECT id FROM contacts WHERE channel='qr')",q.body.ok===true?'sent':'delivery_unknown',id,q.body.ok===true?'accepted':'',q.body.id);if(id){const e=s.get('SELECT * FROM wa_delivery_events WHERE provider_id=?',id);if(e)applyStatus(id,e.status,e.ts);}r.json({ok:true});});
 app.post('/api/qr/ack',(q,r)=>{if(env.QR_ENABLED!=='true')return r.sendStatus(403);const statuses={'-1':'failed','1':'sent','2':'delivered','3':'read','4':'read'};const status=statuses[String(q.body.ack)];if(status&&typeof q.body.id==='string')applyStatus(q.body.id,status,Date.now());r.json({ok:true});});
 app.use('/api',(_q,r)=>r.status(404).json({error:'Unknown API route'}));
 if(existsSync(resolve('dist'))){app.use(express.static(resolve('dist')));app.get('/',(_q,r)=>r.sendFile(resolve('dist/index.html')));}
 app.use((err,_q,r,_next)=>{s.log('request.error','Request failed');r.status(500).json({error:'Request failed'});});
 return {app,s,drain,runSync};
}
