import { randomUUID } from 'node:crypto';
const now=()=>new Date().toISOString();
export function initLab(s){
 s.db.exec("CREATE TABLE IF NOT EXISTS lab_sessions(id TEXT PRIMARY KEY, label TEXT NOT NULL, source_contact TEXT, created TEXT NOT NULL); CREATE TABLE IF NOT EXISTS lab_reviews(message_id TEXT PRIMARY KEY,session_id TEXT NOT NULL, verdict TEXT NOT NULL,expected TEXT NOT NULL,notes TEXT NOT NULL,updated TEXT NOT NULL)");
}
export function createSession(s,input){
 const label=typeof input.label==='string'?input.label.trim().slice(0,100):'';
 const source=typeof input.source==='string'?input.source:'';
 if(source&&(!input.confirm||!s.get("SELECT id FROM contacts WHERE id=? AND channel IN ('wa','qr','sandbox')",source)))throw Error('Select an existing business conversation and confirm isolated replay.');
 const id='lab-'+randomUUID();s.run('INSERT INTO lab_sessions VALUES(?,?,?,?)',id,label||'Test conversation',source||null,now());
 s.run("INSERT INTO contacts(id,channel,external,name,mode,updated) VALUES(?,?,?,?,?,?)",'sandbox:'+id,'sandbox',id,label||'Test conversation','auto',now());
 return {id,contact:'sandbox:'+id};
}
export function listSessions(s){
 return s.all("SELECT l.*, (SELECT COUNT(*) FROM messages WHERE contact='sandbox:'||l.id AND direction='in') turns,(SELECT COUNT(*) FROM lab_reviews WHERE session_id=l.id) reviews FROM lab_sessions l ORDER BY created DESC LIMIT 100");
}
export function session(s,id){
 const row=s.get('SELECT * FROM lab_sessions WHERE id=?',id);if(!row)throw Error('Test session not found');
 const transcript=s.all("SELECT id,body,created,state FROM messages WHERE contact=? AND direction='in' ORDER BY rowid DESC LIMIT 100",row.source_contact||'').reverse();
 return {...row,transcript,messages:s.all("SELECT * FROM messages WHERE contact=? ORDER BY rowid DESC LIMIT 300",'sandbox:'+id).reverse(),reviews:s.all('SELECT * FROM lab_reviews WHERE session_id=? ORDER BY updated DESC',id),runs:s.all("SELECT * FROM ai_runs WHERE contact=? ORDER BY rowid DESC LIMIT 300",'sandbox:'+id)};
}
export function reviewSession(s,id,input){
 const msg=s.get("SELECT id FROM messages WHERE id=? AND contact=? AND direction='out' AND state='simulated'",input.messageId,'sandbox:'+id);
 if(!s.get('SELECT id FROM lab_sessions WHERE id=?',id)||!msg||!['pass','needs_work','fail'].includes(input.verdict))throw Error('Review a generated sandbox reply and select a verdict.');
 const expected=typeof input.expected==='string'?input.expected.trim().slice(0,1500):'',notes=typeof input.notes==='string'?input.notes.trim().slice(0,1500):'';
 s.run('INSERT INTO lab_reviews VALUES(?,?,?,?,?,?) ON CONFLICT(message_id) DO UPDATE SET verdict=excluded.verdict,expected=excluded.expected,notes=excluded.notes,updated=excluded.updated',msg.id,id,input.verdict,expected,notes,now());
 return {ok:true};
}
export function quality(s,scope='all',days=7){
 const channel=scope==='sandbox'?'sandbox':scope==='live'?'live':'all';
 const since=new Date(Date.now()-Math.max(1,Math.min(30,days))*86400000).toISOString();
 const args=[since,channel,channel,channel];
 const where="r.created>=? AND (?='all' OR (?='sandbox' AND c.channel='sandbox') OR (?='live' AND c.channel IN ('qr','wa')))";
 const runs=s.all("SELECT r.* FROM ai_runs r JOIN contacts c ON c.id=r.contact WHERE "+where+" ORDER BY r.rowid DESC LIMIT 5000",...args);
 const stats={valid:runs.filter(r=>r.status==='success').length,local:runs.filter(r=>r.status==='rule').length,failed:runs.filter(r=>r.status==='failed').length,blocked:runs.filter(r=>r.status==='blocked'||r.status==='unstructured'||(r.status==='failed'&&/Blocked:/.test(r.error))).length,ignored:runs.filter(r=>r.status==='skipped').length};
 const grouped=new Map();for(const r of runs.filter(r=>r.model)){if(!grouped.has(r.model))grouped.set(r.model,{model:r.model,valid:0,failed:0,blocked:0,times:[]});const g=grouped.get(r.model);if(r.status==='success'){g.valid++;if(r.latency_ms!=null)g.times.push(r.latency_ms);}else if(r.status==='failed'||r.status==='blocked'||r.status==='unstructured'){g.failed++;if(r.status!=='failed'||/Blocked:/.test(r.error))g.blocked++;}}
 const models=[...grouped.values()].map(({times,...g})=>{times.sort((a,b)=>a-b);return {...g,p50:times.length?times[Math.ceil(times.length*.5)-1]:null,p95:times.length?times[Math.ceil(times.length*.95)-1]:null}}).sort((a,b)=>b.valid+b.failed-a.valid-a.failed);
 return {scope:channel,since,stats,models,reviewCounts:s.all('SELECT verdict,COUNT(*) n FROM lab_reviews WHERE updated>=? GROUP BY verdict',since),recent:runs.slice(0,50).map(r=>({id:r.id,created:r.created,status:r.status,model:r.model,intent:r.intent,error:r.error,latency_ms:r.latency_ms,contact:r.contact,message_id:r.message_id}))};
}
