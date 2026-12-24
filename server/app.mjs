import {skills,saveSkill,routing,saveRouting} from './skills.mjs';
import {getFields,saveField,staffValue,noteSave,noteDelete,profile} from './memory.mjs';
import express from 'express';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { openStore, provider, validProvider, completeDetailed, listModels, providerError, intake, processMessage, safeEqual, signature, now } from './core.mjs';
import { syncWebsite,saveManual } from './knowledge.mjs';
export function createApp(env=process.env,fetcher=fetch){
 if(!env.ADMIN_TOKEN||env.ADMIN_TOKEN.length<16)throw Error('ADMIN_TOKEN must contain at least 16 characters.');
 const s=openStore(env.DB_PATH||'data/hub.sqlite',env.CONFIG_SECRET||env.ADMIN_TOKEN);
 const app=express();app.disable('x-powered-by');app.use(express.json({limit:'1mb',verify:(req,_res,buf)=>req.raw=buf}));
 app.use((_req,res,next)=>{res.set('X-Content-Type-Options','nosniff');res.set('Referrer-Policy','no-referrer');res.set('Cache-Control','no-store');next()});
 const live=env.LIVE_SEND==='true',telegramUsers=new Set((env.TELEGRAM_ALLOWED_USERS||'').split(',').map(x=>x.trim()).filter(Boolean));
 const qrLive=()=>env.QR_ENABLED==='true'&&s.setting('qrLive',live?'true':'false')==='true';
 let qrHeartbeat=0,qrStatus='offline';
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
   s.run("UPDATE messages SET state='sent' WHERE id=?",m.id);s.log('reply.sent',m.channel);
  }catch{s.run("UPDATE messages SET state='delivery_unknown' WHERE id=?",m.id);s.log('delivery.error',m.channel+' — check provider before retry');}
 };
 const active=new Map();
 let delivering=false;
 async function drain({force=true}={}){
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
  if(!delivering){delivering=true;try{for(const row of pending())await delivery(row);}finally{delivering=false}}
  await Promise.allSettled(jobs);
  if(!delivering){delivering=true;try{for(const row of pending())await delivery(row);}finally{delivering=false}}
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
 app.get('/api/skills',(_q,r)=>r.json({skills:skills(s),routing:routing(s)}));
 app.put('/api/skills/:id',(q,r)=>{try{saveSkill(s,q.params.id,q.body);r.json({ok:true});}catch(e){r.status(400).json({error:e.message});}});
 app.post('/api/skills',(q,r)=>{try{const id=randomUUID();saveSkill(s,id,q.body);r.json({id});}catch(e){r.status(400).json({error:e.message});}});
 app.put('/api/routing',(q,r)=>{try{saveRouting(s,q.body);r.json({ok:true});}catch(e){r.status(400).json({error:e.message});}});
 app.get('/api/state',(_q,r)=>{
  const p=provider(s,env);r.json({live:live||qrLive(),qrLive:qrLive(),qrStatus:Date.now()-qrHeartbeat<18000?qrStatus:'offline',knowledgeLastSync:s.setting('knowledgeLastSync'),replyMode:s.setting('replyMode','review'),provider:{baseURL:p.baseURL,model:p.model,hasKey:!!p.apiKey,configError:p.configError,lastTest:s.setting('providerLastTest','')},aiRuns:s.all('SELECT * FROM ai_runs ORDER BY rowid DESC LIMIT 1500'),aiStats:s.get("SELECT COUNT(*) total,SUM(CASE WHEN status IN ('success','unstructured') THEN 1 ELSE 0 END) success,SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) failed,SUM(CASE WHEN status='skipped' THEN 1 ELSE 0 END) skipped,ROUND(AVG(CASE WHEN status IN ('success','unstructured') THEN latency_ms END)) avgLatency FROM ai_runs"),channels:{wa:!!(env.WA_TOKEN&&env.WA_PHONE_ID&&env.WA_APP_SECRET&&env.WA_VERIFY_TOKEN&&env.WA_GRAPH_VERSION),telegram:!!(env.TELEGRAM_TOKEN&&env.TELEGRAM_WEBHOOK_SECRET&&telegramUsers.size),qr:env.QR_ENABLED==='true'},contacts:s.all('SELECT * FROM contacts ORDER BY updated DESC LIMIT 200'),messages:s.all('SELECT * FROM messages ORDER BY rowid DESC LIMIT 1000').reverse(),leads:s.all('SELECT l.*,c.name,c.external,c.channel FROM leads l JOIN contacts c ON c.id=l.contact ORDER BY l.updated DESC LIMIT 200'),knowledge:s.all('SELECT * FROM knowledge ORDER BY url LIMIT 500'),logs:s.all('SELECT * FROM logs ORDER BY id DESC LIMIT 100')});
 });
 app.put('/api/provider',(q,r)=>{
  try{const url=validProvider(q.body.baseURL,q.body.model);s.set('baseURL',url);s.set('model',q.body.model);if(q.body.apiKey!==undefined)s.set('apiKey',s.seal(String(q.body.apiKey)));s.set('providerLastTest','');s.log('provider.updated');r.json({ok:true});}catch(e){r.status(400).json({error:e.message});}
 });
 app.post('/api/provider/test',async(_q,r)=>{
  try{const result=await completeDetailed(provider(s,env),[{role:'user',content:'Reply with OK.'}],fetcher);const summary={ok:true,model:result.model,latency:result.latency,at:now()};s.set('providerLastTest',JSON.stringify(summary));s.log('llm.test','Success · '+result.latency+' ms');r.json(result);}
  catch(e){const err=providerError(e);s.set('providerLastTest',JSON.stringify({ok:false,error:err.message,at:now()}));s.log('llm.test_failed',err.message);r.status(502).json({error:err.message,code:err.code});}
 });
 app.get('/api/provider/models',async(_q,r)=>{try{r.json({models:await listModels(provider(s,env),fetcher)});}catch(e){const err=providerError(e);r.status(502).json({error:err.message,code:err.code});}});
 app.post('/api/retry/:id',(q,r)=>{
  const m=s.get("SELECT m.*,c.mode FROM messages m JOIN contacts c ON c.id=m.contact WHERE m.id=? AND direction='in' AND state IN ('ai_failed','interrupted')",q.params.id);
  if(!m)return r.status(409).json({error:'Only failed or interrupted inbound messages can be retried'});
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
   (SELECT COUNT(*) FROM messages WHERE contact=c.id AND state='ai_failed') unresolved,
   (SELECT COUNT(*) FROM ai_runs WHERE contact=c.id AND status IN ('success','unstructured')) llm_success,
   (SELECT COUNT(*) FROM ai_runs WHERE contact=c.id AND status='failed') llm_failed
   FROM contacts c LEFT JOIN leads l ON c.id=l.contact WHERE c.channel<>'telegram' ORDER BY c.updated DESC LIMIT 1000`).map(c=>({...c,latest:s.get("SELECT status,model,intent,language,summary,next_action,error,created FROM ai_runs WHERE contact=? ORDER BY rowid DESC LIMIT 1",c.id)||null,latestAnalysis:s.get("SELECT intent,language,summary,next_action,created FROM ai_runs WHERE contact=? AND status='success' ORDER BY rowid DESC LIMIT 1",c.id)||null}));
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
 app.post('/api/sandbox',async(q,r)=>{if(typeof q.body.body!=='string'||!q.body.body.trim())return r.sendStatus(400);const external=String(q.body.external||'test-customer').slice(0,100);const id=intake(s,{channel:'sandbox',external,id:randomUUID(),name:'Test customer',body:q.body.body});await drain();r.json({id,contact:'sandbox:'+external});});
 app.put('/api/contacts/:id',(q,r)=>{if(!['human','auto'].includes(q.body.mode))return r.sendStatus(400);if(!s.run('UPDATE contacts SET mode=? WHERE id=?',q.body.mode,q.params.id).changes)return r.sendStatus(404);if(q.body.mode==='human')s.run("UPDATE messages SET state='review' WHERE contact=? AND state='pending'",q.params.id);s.log('contact.mode',q.body.mode);r.json({ok:true});});
 app.post('/api/reply/:id',(q,r)=>{
  const c=s.get('SELECT * FROM contacts WHERE id=?',q.params.id);if(!c)return r.sendStatus(404);
  if(typeof q.body.body!=='string'||!q.body.body.trim()||q.body.body.length>3500)return r.sendStatus(400);
  s.run('INSERT INTO messages(id,contact,direction,body,state,created,origin) VALUES(?,?,?,?,?,?,?)',randomUUID(),c.id,'out',q.body.body,'pending',now(),'manual');s.log('manual.reply',c.channel);r.json({ok:true});
 });
 app.post('/api/review/:id',(q,r)=>{
  if(!['approve','reject'].includes(q.body.action))return r.sendStatus(400);
  const m=s.get("SELECT * FROM messages WHERE id=? AND direction='out' AND state='review'",q.params.id);if(!m)return r.sendStatus(404);
  const body=q.body.body??m.body;if(typeof body!=='string'||!body.trim()||body.length>3500)return r.sendStatus(400);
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
 app.post('/api/qr/inbound',(q,r)=>{if(env.QR_ENABLED!=='true')return r.sendStatus(403);const {id,external,body,name}=q.body;if(!/^\d+@(?:c\.us|lid)$/.test(external)||typeof body!=='string'||!body.trim()||typeof id!=='string')return r.sendStatus(400);intake(s,{channel:'qr',id,external,body,name});r.json({ok:true});});
 app.post('/api/qr/claim',(_q,r)=>{if(env.QR_ENABLED!=='true'||!qrLive())return r.sendStatus(403);const row=s.get("SELECT m.*,c.external FROM messages m JOIN contacts c ON c.id=m.contact WHERE m.state='pending' AND m.direction='out' AND c.channel='qr' ORDER BY m.rowid LIMIT 1");if(!row)return r.json(null);s.run("UPDATE messages SET state='sending' WHERE id=?",row.id);r.json({id:row.id,to:row.external,body:row.body});});
 app.post('/api/qr/result',(q,r)=>{if(env.QR_ENABLED!=='true')return r.sendStatus(403);s.run("UPDATE messages SET state=? WHERE id=? AND state='sending' AND contact IN (SELECT id FROM contacts WHERE channel='qr')",q.body.ok===true?'sent':'delivery_unknown',q.body.id);r.json({ok:true});});
 app.use('/api',(_q,r)=>r.status(404).json({error:'Unknown API route'}));
 if(existsSync(resolve('dist'))){app.use(express.static(resolve('dist')));app.get('/',(_q,r)=>r.sendFile(resolve('dist/index.html')));}
 app.use((err,_q,r,_next)=>{s.log('request.error','Request failed');r.status(500).json({error:'Request failed'});});
 return {app,s,drain,runSync};
}
