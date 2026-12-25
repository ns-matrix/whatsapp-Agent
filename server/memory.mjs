import {labelledFields,isServiceEvidence,canonicalService,extinguisherMention} from './enquiry.mjs';
import {randomUUID} from 'node:crypto';
const now=()=>new Date().toISOString();
const trim=(v,n=500)=>typeof v==='string'?v.trim().slice(0,n):'';
const normal=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
const parse=(v)=>{try{return JSON.parse(v||'{}')}catch{return {}}};
const keys=['customerName','company','siteLocation','service','requirement','quantity','preferredTime'];
const defaults=[
 ['customerName','Customer name','Name explicitly supplied by the customer; optional.',0],
 ['company','Company / building','Company or building name if relevant.',0],
 ['service','Requested service','Fire safety service or product requested.',1],
 ['siteLocation','Site area / city','General city or site area; not a private home address unless truly needed.',1],
 ['requirement','Requirement / scope','Customer’s stated need or scope of work.',1],
 ['quantity','Quantity','Stated quantity, if applicable.',0],
 ['preferredTime','Preferred contact time','Preferred time for follow-up; not an appointment booking.',0]
];
export function initMemory(s){
 s.db.exec(`
 CREATE TABLE IF NOT EXISTS memory_fields(key TEXT PRIMARY KEY,label TEXT NOT NULL,description TEXT NOT NULL,required INTEGER NOT NULL DEFAULT 0,enabled INTEGER NOT NULL DEFAULT 1,position INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS customer_memory(contact TEXT NOT NULL REFERENCES contacts(id),field_key TEXT NOT NULL REFERENCES memory_fields(key),value TEXT NOT NULL,source TEXT NOT NULL,evidence_id TEXT,evidence TEXT,locked INTEGER NOT NULL DEFAULT 0,updated TEXT NOT NULL,PRIMARY KEY(contact,field_key));
 CREATE TABLE IF NOT EXISTS customer_profiles(contact TEXT PRIMARY KEY REFERENCES contacts(id),summary TEXT NOT NULL DEFAULT '',language TEXT NOT NULL DEFAULT '',next_action TEXT NOT NULL DEFAULT '',message_id TEXT,updated TEXT);
 CREATE TABLE IF NOT EXISTS profile_notes(id TEXT PRIMARY KEY,contact TEXT NOT NULL REFERENCES contacts(id),body TEXT NOT NULL,share_ai INTEGER NOT NULL DEFAULT 0,created TEXT NOT NULL,updated TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS memory_events(id TEXT PRIMARY KEY,contact TEXT NOT NULL REFERENCES contacts(id),event TEXT NOT NULL,field_key TEXT,previous TEXT,value TEXT,source TEXT,message_id TEXT,created TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS memory_events_contact ON memory_events(contact,created);
 `);
 defaults.forEach(([key,label,desc,required],i)=>s.run('INSERT OR IGNORE INTO memory_fields(key,label,description,required,position) VALUES(?,?,?,?,?)',key,label,desc,required,i+1));
}
export const getFields=s=>s.all('SELECT * FROM memory_fields ORDER BY position,key');
const record=(s,cid,event,field='',before='',value='',source='',msg=null)=>s.run('INSERT INTO memory_events VALUES(?,?,?,?,?,?,?,?,?)',randomUUID(),cid,event,field,before,value,source,msg,now());
export function ensureLegacy(s,cid){
 const marker=s.get('SELECT contact FROM customer_profiles WHERE contact=?',cid);
 if(marker)return;
 s.run('INSERT OR IGNORE INTO customer_profiles(contact,updated) VALUES(?,?)',cid,now());
 const details=parse(s.get('SELECT details FROM leads WHERE contact=?',cid)?.details);
 for(const k of keys)if(trim(details[k])){
  const v=trim(details[k]);
  s.run('INSERT OR IGNORE INTO customer_memory(contact,field_key,value,source,locked,updated) VALUES(?,?,?,?,0,?)',cid,k,v,'legacy',now());
  record(s,cid,'legacy_import',k,'',v,'legacy');
 }
}
function assertContact(s,cid){const c=s.get('SELECT * FROM contacts WHERE id=?',cid);if(!c||c.channel==='telegram')throw Error('Business customer not found');return c;}
export function saveField(s,input,key=null){
 const label=trim(input.label,100),desc=trim(input.description,500),required=input.required===true?1:0,enabled=input.enabled===false?0:1;
 if(!label)throw Error('Field name is required');
 // Data collection must be related to sales/service enquiries; never create secret or payment fields.
 if(/password|otp|one.time.password|pin code|aadhar|aadhaar|credit card|debit card|bank account|passport|national id|social security|api key|private key/i.test(label+' '+desc))throw Error('Do not collect credentials, identity documents or payment data.');
 if(!key&&s.get('SELECT COUNT(*) AS n FROM memory_fields').n>=60)throw Error('Maximum 60 workflow fields. Disable or edit existing fields.');
 const current=key?s.get('SELECT * FROM memory_fields WHERE key=?',key):null;if(key&&!current)throw Error('Field not found');
 const position=Number.isInteger(input.position)&&input.position>=1&&input.position<=1000?input.position:current?.position??(s.get('SELECT MAX(position) AS p FROM memory_fields').p||0)+1;
 const id=key||'custom_'+randomUUID().replaceAll('-','').slice(0,12);
 s.run('INSERT INTO memory_fields(key,label,description,required,enabled,position) VALUES(?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET label=excluded.label,description=excluded.description,required=excluded.required,enabled=excluded.enabled,position=excluded.position',id,label,desc,required,enabled,position);
 return id;
}
function writeValue(s,cid,key,value,source,evidence_id=null,evidence='',locked=0){
 const old=s.get('SELECT * FROM customer_memory WHERE contact=? AND field_key=?',cid,key);
 if(old&&old.value===value&&old.source===source&&old.locked===locked&&old.evidence_id===evidence_id)return;
 s.run('INSERT INTO customer_memory(contact,field_key,value,source,evidence_id,evidence,locked,updated) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(contact,field_key) DO UPDATE SET value=excluded.value,source=excluded.source,evidence_id=excluded.evidence_id,evidence=excluded.evidence,locked=excluded.locked,updated=excluded.updated',cid,key,value,source,evidence_id,evidence,locked,now());
 record(s,cid,'field_updated',key,old?.value||'',value,source,evidence_id);
}
export function staffValue(s,cid,key,input){
 assertContact(s,cid);ensureLegacy(s,cid);
 if(!s.get('SELECT key FROM memory_fields WHERE key=?',key))throw Error('Field not found');
 if(typeof input.value!=='string'||input.value.length>500)throw Error('Enter a value of at most 500 characters.');
 // An unlocked staff edit still carries staff provenance; model may only replace it with new explicit customer text.
 writeValue(s,cid,key,trim(input.value),'staff',null,'',input.locked===false?0:1);
 const lead=s.get('SELECT details FROM leads WHERE contact=?',cid);
 if(lead&&keys.includes(key)){const d=parse(lead.details);if(trim(input.value))d[key]=trim(input.value);else delete d[key];s.run('UPDATE leads SET details=?,updated=? WHERE contact=?',JSON.stringify(d),now(),cid);}
}
export function captureMemory(s,cid,messageId,candidate){
 if(!candidate||typeof candidate!=='object'||Array.isArray(candidate))return {};
 ensureLegacy(s,cid);
 const accepted={};const rows=s.all("SELECT id,body,rowid AS seq FROM messages WHERE contact=? AND direction='in' AND rowid<=(SELECT rowid FROM messages WHERE id=? AND contact=?) ORDER BY rowid DESC LIMIT 500",cid,messageId,cid);
 for(const f of getFields(s).filter(f=>f.enabled)){
  let value=trim(candidate[f.key]);if(value.length<2&&!(f.key==='quantity'&&/^[1-9]$/.test(value)))continue;
  if(f.key==='customerName'&&/\b(?:and\s+)?(?:my\s+)?(?:location|site|area|city|requirement|company|quantity)\s+(?:is|at)\b/i.test(value))continue;
  // Location fragments, queries and greetings are not names even if a model labels them that way.
  if(f.key==='customerName'&&(/^(?:from|at|in|site|location|where|what|why|how|hello|hi|need|want|please|yes|no)\b/i.test(value)||/[?\d]/.test(value)))continue;
  // Require an exact offered substring from this customer's inbound messages.
  const evidence=rows.find(r=>(f.key==='quantity'&&/^\d+$/.test(value)?new RegExp('(?:^|[^0-9])'+value+'(?:$|[^0-9])').test(r.body):normal(r.body).includes(normal(value)))||(f.key==='service'&&isServiceEvidence(value,r.body)));
  if(!evidence)continue;
  const prev=s.get('SELECT * FROM customer_memory WHERE contact=? AND field_key=?',cid,f.key);
  if(prev?.locked)continue;
  if(f.key==='service'&&prev?.value&&extinguisherMention.test(prev.value)&&/^(?:refilling|refill|maintenance|amc|recharge|servicing|new supply)$/i.test(value))continue;
  if(f.key==='service')value=canonicalService(value,evidence.body);
  const prevSeq=prev?.evidence_id?s.get('SELECT rowid AS seq FROM messages WHERE id=? AND contact=?',prev.evidence_id,cid)?.seq||0:0;
  if(prev?.value&&evidence.seq<prevSeq)continue;
  if(prev?.source==='staff'&&evidence.id!==messageId)continue;
  if(prev?.value===value)continue;
  writeValue(s,cid,f.key,value,'customer',evidence.id,trim(evidence.body,1200),0);
  accepted[f.key]=value;
 }
 // Return current canonical lead data, including locked staff corrections; never reintroduce cleared fields.
 return Object.fromEntries(s.all('SELECT field_key,value FROM customer_memory WHERE contact=?',cid).filter(r=>keys.includes(r.field_key)&&r.value).map(r=>[r.field_key,r.value]));
}
export function saveSummary(s,cid,msg,out){
 if(!out?.structured||!out.summary||out.action==='ignore')return;
 ensureLegacy(s,cid);
 const old=s.get('SELECT * FROM customer_profiles WHERE contact=?',cid);
 const oldSeq=old.message_id?s.get('SELECT rowid AS seq FROM messages WHERE id=? AND contact=?',old.message_id,cid)?.seq||0:0;
 const seq=s.get('SELECT rowid AS seq FROM messages WHERE id=? AND contact=?',msg,cid)?.seq||0;
 if(seq<oldSeq)return; // a retry of an older message must not replace newer memory
 s.run('UPDATE customer_profiles SET summary=?,language=?,next_action=?,message_id=?,updated=? WHERE contact=?',trim(out.summary,1300),trim(out.language,50),trim(out.nextAction,500),msg,now(),cid);
}
export function noteSave(s,cid,input,id=null){
 assertContact(s,cid);ensureLegacy(s,cid);const body=trim(input.body,3000);if(!body)throw Error('Note is required');
 if(id&&!s.get('SELECT id FROM profile_notes WHERE id=? AND contact=?',id,cid))throw Error('Note not found');
 const key=id||randomUUID();s.run('INSERT INTO profile_notes VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body,share_ai=excluded.share_ai,updated=excluded.updated',key,cid,body,input.shareAI===true?1:0,now(),now());record(s,cid,id?'note_updated':'note_added','','','',input.shareAI===true?'staff_shared':'staff_private');return key;
}
export function noteDelete(s,cid,id){assertContact(s,cid);if(!s.run('DELETE FROM profile_notes WHERE id=? AND contact=?',id,cid).changes)throw Error('Note not found');record(s,cid,'note_deleted','','','','staff');}
export function profile(s,cid,{before=null,limit=60,includeHistory=true}={}){
 const c=assertContact(s,cid);ensureLegacy(s,cid);
 const bad=s.get("SELECT * FROM customer_memory WHERE contact=? AND field_key='customerName' AND locked=0",cid);
 if(bad?.value&&/\b(?:location|site|area|city)\s+is\b/i.test(bad.value)&&bad.evidence_id){const evidence=s.get("SELECT body FROM messages WHERE id=? AND contact=? AND direction='in'",bad.evidence_id,cid);const fixed=labelledFields(evidence?.body||'');if(fixed.customerName){writeValue(s,cid,'customerName',fixed.customerName,'customer',bad.evidence_id,bad.evidence,0);const lead=s.get('SELECT details FROM leads WHERE contact=?',cid);if(lead){const d=parse(lead.details);d.customerName=fixed.customerName;s.run('UPDATE leads SET details=? WHERE contact=?',JSON.stringify(d),cid)}}}
 const service=s.get("SELECT * FROM customer_memory WHERE contact=? AND field_key='service' AND locked=0",cid);
 if(service&&/^(?:refilling|refill|recharge|servicing)$/i.test(service.value)&&service.evidence_id&&!s.get("SELECT value FROM customer_memory WHERE contact=? AND field_key='requirement'",cid)?.value&&!s.get("SELECT locked FROM customer_memory WHERE contact=? AND field_key='requirement'",cid)?.locked){const prior=s.all("SELECT id,body FROM messages WHERE contact=? AND direction='in' AND rowid<(SELECT rowid FROM messages WHERE id=?) ORDER BY rowid DESC LIMIT 40",cid,service.evidence_id).find(m=>isServiceEvidence('fire extinguisher',m.body));if(prior){writeValue(s,cid,'service','fire extinguisher','customer',prior.id,prior.body.slice(0,1200),0);const scope=s.get("SELECT locked FROM customer_memory WHERE contact=? AND field_key='requirement'",cid);if(!scope?.locked){writeValue(s,cid,'requirement',service.value,'customer',service.evidence_id,service.evidence||'',0);const l=s.get('SELECT details FROM leads WHERE contact=?',cid);if(l){const d=parse(l.details);d.service='fire extinguisher';d.requirement=service.value;s.run('UPDATE leads SET details=? WHERE contact=?',JSON.stringify(d),cid);}}}}
 const defs=getFields(s),values=s.all('SELECT * FROM customer_memory WHERE contact=?',cid),lead=s.get('SELECT state,details FROM leads WHERE contact=?',cid);
 const byKey=new Map(values.map(v=>[v.field_key,v]));
 const required=defs.filter(f=>f.enabled&&f.required),missing=required.filter(f=>!byKey.get(f.key)?.value),completed=required.length-missing.length;
 let stage=lead?.state==='closed'?'closed':c.mode==='human'?'human_handover':!lead?'new':missing.length?'collecting':'ready_for_review';
 const p=s.get('SELECT * FROM customer_profiles WHERE contact=?',cid);
 const location=byKey.get('siteLocation'),warnings=[];
 const name=byKey.get('customerName');if(name?.value&&!name.locked&&/^(?:from|at|in|site|location|where|what|why|how)\b|\b(?:location|site|area|city)\s+is\b/i.test(name.value))warnings.push('The captured customer name resembles a location or question. Verify and correct it in Profile.');
 if(location?.value&&!location.locked&&(location.source==='legacy'||/\?/.test(location.evidence||'')))warnings.push('Site location is based on legacy or question-form evidence. Verify it with the customer before relying on it.');
 const result={warnings,contact:c,fields:defs.map(f=>({...f,memory:byKey.get(f.key)||null})),summary:p?.summary||'',language:p?.language||'',nextAction:p?.next_action||'',summaryMessageId:p?.message_id||'',stage,required:required.length,completed,missing:missing.map(f=>({key:f.key,label:f.label})),leadState:lead?.state||null,notes:s.all('SELECT * FROM profile_notes WHERE contact=? ORDER BY updated DESC LIMIT 100',cid),events:s.all('SELECT * FROM memory_events WHERE contact=? ORDER BY rowid DESC LIMIT 100',cid)};
 if(includeHistory){const b=Number.isInteger(before)&&before>0?before:Number.MAX_SAFE_INTEGER,l=Math.max(1,Math.min(100,Math.floor(Number(limit)||60)));const hist=s.all('SELECT rowid AS seq,* FROM messages WHERE contact=? AND rowid<? ORDER BY rowid DESC LIMIT ?',cid,b,l+1);result.hasMore=hist.length>l;result.history=hist.slice(0,l).reverse();result.before=result.history[0]?.seq||null;result.messageCount=s.get('SELECT COUNT(*) n FROM messages WHERE contact=?',cid).n;}
 return result;
}
export function buildMemoryContext(s,cid,messageId,text){
 const p=profile(s,cid,{includeHistory:false}),enabled=p.fields.filter(f=>f.enabled),known=enabled.filter(f=>f.memory?.value).map(f=>({key:f.key,label:f.label,value:f.memory.value,source:f.memory.source,locked:!!f.memory.locked}));
 const terms=new Set(normal(text).match(/[\p{L}\p{N}]{3,}/gu)||[]);
 // Search older messages from this exact channel/contact; only a few matches supplement the recent window.
 const older=s.all("SELECT id,body,direction,created FROM messages WHERE contact=? AND rowid<(SELECT rowid FROM messages WHERE id=? AND contact=?) AND (direction='in' OR state IN ('sent','simulated')) ORDER BY rowid DESC LIMIT 500 OFFSET 24",cid,messageId,cid).map(r=>({...r,score:[...terms].filter(t=>normal(r.body).includes(t)).length})).filter(r=>r.score>0).sort((a,b)=>b.score-a.score).slice(0,5).map(r=>({direction:r.direction,text:r.body.slice(0,500),created:r.created}));
 return {fields:enabled.slice(0,60).map(f=>({key:f.key,label:f.label,description:f.description,required:!!f.required})),known:known.slice(0,60),stage:p.stage,missing:p.missing.slice(0,15),nextMissing:p.missing[0]||null,priorSummary:p.summary.slice(0,1300),language:p.language,sharedNotes:p.notes.filter(n=>n.share_ai).slice(0,8).map(n=>n.body.slice(0,600)),olderRelevant:older};
}
