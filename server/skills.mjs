const defaults=[
 ['conversation','Natural conversation','Use the customer’s language, be warm, concise, not repetitive. Answer their question first and ask at most one short follow-up. Don’t introduce yourself again in an ongoing chat.'],
 ['qualification','Customer qualification','For a genuine service enquiry, ask for their name early if unknown, after answering direct questions; capture company/building where relevant, service, site area, scope and preferred contact time. Ask one missing field at a time. Do not make unrequested sales pitches.'],
 ['grounding','Verified business information','Use approved company knowledge. Never confuse a customer site or service location with the business office. Do not claim a location, price, stock, certification or appointment that is not verified.'],
 ['memory','Context & memory','Treat multiple rapid messages as one turn, use known profile fields and prior context, and never ask a question already answered. Preserve corrections and staff-locked data.'],
 ['handover','Human escalation','Escalate technical safety questions, complaints and commitments to the team. Never claim an appointment, human callback or external action occurred unless recorded.']
];
export function initSkills(s){
 s.db.exec('CREATE TABLE IF NOT EXISTS agent_skills(id TEXT PRIMARY KEY,title TEXT NOT NULL,instructions TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 1)');
 for(const [id,title,instructions] of defaults)s.run('INSERT OR IGNORE INTO agent_skills VALUES(?,?,?,1)',id,title,instructions);
}
export function skills(s){return s.all('SELECT * FROM agent_skills ORDER BY rowid')}
export function saveSkill(s,id,input){
 if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id)||typeof input.title!=='string'||!input.title.trim()||typeof input.instructions!=='string'||!input.instructions.trim())throw Error('Skill title and instructions are required');
 if(s.get('SELECT COUNT(*) n FROM agent_skills').n>=20&&!s.get('SELECT id FROM agent_skills WHERE id=?',id))throw Error('Maximum 20 skills');
 s.run('INSERT INTO agent_skills VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,instructions=excluded.instructions,enabled=excluded.enabled',id,input.title.trim().slice(0,100),input.instructions.trim().slice(0,1400),input.enabled===false?0:1);
}
export function activeSkills(s){return skills(s).filter(x=>x.enabled).slice(0,20).map(x=>({title:x.title,instructions:x.instructions.slice(0,900)}))}
export function routing(s){
 let models=[];try{models=JSON.parse(s.setting('raceModels','[]'))}catch{}
 return {jsonMode:s.setting('jsonMode','auto'),engine:s.setting('engineMode','hybrid'),budget:Math.max(8,Math.min(45,Number(s.setting('turnBudget','18'))||18)),output:Math.max(128,Math.min(1200,Number(s.setting('outputLimit','450'))||450)),models:Array.isArray(models)?models:[],mode:s.setting('raceMode','single'),timeout:Math.max(10,Math.min(60,Number(s.setting('modelTimeout','35'))||35)),retries:Math.max(0,Math.min(2,Number(s.setting('modelRetries','1'))||0)),debounce:Math.max(500,Math.min(5000,Number(s.setting('debounceMs','1800'))||1800)),contacts:Math.max(1,Math.min(3,Number(s.setting('parallelContacts','3'))||3))};
}
export function saveRouting(s,b){
 if(!['single','race','hedge'].includes(b.mode)||!Array.isArray(b.models)||b.models.length>2)throw Error('Choose one primary and at most two additional models.');
 const models=[...new Set(b.models.map(x=>typeof x==='string'?x.trim().slice(0,200):'').filter(Boolean))];
 for(const [key,value,min,max] of [['modelTimeout',b.timeout,10,60],['modelRetries',b.retries,0,2],['debounceMs',b.debounce,500,5000],['parallelContacts',b.contacts,1,3]]){if(!Number.isInteger(value)||value<min||value>max)throw Error('Invalid routing setting: '+key);}
 if(b.jsonMode!==undefined&&!['auto','on','off'].includes(b.jsonMode))throw Error('Invalid structured response mode');
 if(b.jsonMode!==undefined)s.set('jsonMode',b.jsonMode);
 if(b.engine!==undefined&&!['hybrid','llm'].includes(b.engine))throw Error('Invalid engine');
 if(b.budget!==undefined&&(!Number.isInteger(b.budget)||b.budget<8||b.budget>45))throw Error('Invalid turn budget');
 if(b.output!==undefined&&(!Number.isInteger(b.output)||b.output<128||b.output>1200))throw Error('Invalid output limit');
 if(b.engine!==undefined)s.set('engineMode',b.engine);
 if(b.budget!==undefined)s.set('turnBudget',b.budget);
 if(b.output!==undefined)s.set('outputLimit',b.output);
 s.set('raceModels',JSON.stringify(models));s.set('raceMode',b.mode);s.set('modelTimeout',b.timeout);s.set('modelRetries',b.retries);s.set('debounceMs',b.debounce);s.set('parallelContacts',b.contacts);
}
