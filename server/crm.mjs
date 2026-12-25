import {randomUUID} from 'node:crypto';
const now=()=>new Date().toISOString();
const stages=['new','qualified','proposal','won','lost'];
const text=(v,max=500,required=false)=>{if(typeof v!=='string'||v.length>max||(required&&!v.trim()))throw Error('Enter a valid text value (maximum '+max+' characters).');return v.trim()};
const choice=(v,options)=>{if(!options.includes(v))throw Error('Invalid selection.');return v};
const number=(v,min=0,max=1000000000)=>{if(!Number.isSafeInteger(v)||v<min||v>max)throw Error('Invalid numeric value.');return v};
const date=v=>{if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT/.test(v)||!/(Z|[+-]\d\d:\d\d)$/.test(v)||!Number.isFinite(Date.parse(v)))throw Error('Choose a date and time.');return new Date(v).toISOString()};
const tx=(s,fn)=>{s.db.exec('BEGIN IMMEDIATE');try{const result=fn();s.db.exec('COMMIT');return result}catch(e){s.db.exec('ROLLBACK');throw e}};
const found=(s,table,id)=>{const x=s.get('SELECT * FROM '+table+' WHERE id=?',String(id??''));if(!x)throw Error('Selected record not found.');return x};
const customer=(s,id)=>{const c=found(s,'contacts',id);if(!['qr','wa','sandbox'].includes(c.channel))throw Error('Only WhatsApp or sandbox contacts are supported.');return c};
export function initCRM(s){
 s.db.exec(`
 CREATE TABLE IF NOT EXISTS crm_members(id TEXT PRIMARY KEY,name TEXT NOT NULL,active INTEGER DEFAULT 1);
 CREATE TABLE IF NOT EXISTS crm_contacts(id TEXT PRIMARY KEY REFERENCES contacts(id),assignee TEXT REFERENCES crm_members(id),tags TEXT DEFAULT '[]',consent INTEGER DEFAULT 0,consent_at TEXT,updated TEXT);
 CREATE TABLE IF NOT EXISTS crm_deals(id TEXT PRIMARY KEY,contact TEXT REFERENCES contacts(id),title TEXT,stage TEXT,value INTEGER,notes TEXT,updated TEXT);
 CREATE TABLE IF NOT EXISTS crm_products(id TEXT PRIMARY KEY,name TEXT,sku TEXT,description TEXT,price INTEGER,payment TEXT,active INTEGER,updated TEXT);
 CREATE TABLE IF NOT EXISTS crm_orders(id TEXT PRIMARY KEY,contact TEXT REFERENCES contacts(id),product TEXT REFERENCES crm_products(id),item TEXT,quantity INTEGER,unit_price INTEGER,payment TEXT,status TEXT,updated TEXT);
 CREATE TABLE IF NOT EXISTS crm_resources(id TEXT PRIMARY KEY,name TEXT);
 CREATE TABLE IF NOT EXISTS crm_bookings(id TEXT PRIMARY KEY,contact TEXT REFERENCES contacts(id),resource TEXT REFERENCES crm_resources(id),title TEXT,start TEXT,end TEXT,status TEXT,remind_at TEXT,reminded INTEGER DEFAULT 0,updated TEXT);
 CREATE TABLE IF NOT EXISTS crm_campaigns(id TEXT PRIMARY KEY,title TEXT,body TEXT,due TEXT,status TEXT,recipients TEXT,updated TEXT);
 CREATE TABLE IF NOT EXISTS crm_rules(id TEXT PRIMARY KEY,trigger TEXT,reply TEXT,enabled INTEGER,updated TEXT);
 CREATE TABLE IF NOT EXISTS crm_jobs(id TEXT PRIMARY KEY,contact TEXT REFERENCES contacts(id),message TEXT REFERENCES messages(id),kind TEXT,created TEXT);
 CREATE INDEX IF NOT EXISTS crm_booking_resource ON crm_bookings(resource,start,end);
 `);
}
function draft(s,key,contact,body,kind){
 if(s.get('SELECT id FROM crm_jobs WHERE id=?',key))return false;
 const m=randomUUID();s.run("INSERT INTO messages(id,contact,direction,body,state,created,origin) VALUES(?,?,'out',?,'review',?,'crm')",m,contact,body,now());
 s.run('INSERT INTO crm_jobs VALUES(?,?,?,?,?)',key,contact,m,kind,now());return true;
}
const opted=s=>s.all("SELECT c.id FROM contacts c JOIN crm_contacts x ON x.id=c.id WHERE c.channel='qr' AND x.consent=1").map(x=>x.id);
export function crmConsent(s,id){return s.get('SELECT consent FROM crm_contacts WHERE id=?',id)?.consent===1}
export function revokeCRMConsent(s,id){
 s.run("INSERT INTO crm_contacts(id,consent,updated) VALUES(?,0,?) ON CONFLICT(id) DO UPDATE SET consent=0,updated=excluded.updated",id,now());
 s.run("UPDATE messages SET state='rejected' WHERE contact=? AND state IN ('review','pending') AND id IN (SELECT message FROM crm_jobs WHERE kind IN ('campaign','booking'))",id);
}
export function crmRule(s,body){return s.all('SELECT * FROM crm_rules WHERE enabled=1 ORDER BY updated DESC,id').find(r=>r.trigger.toLowerCase()===body.trim().toLowerCase())}
export function crmTick(s,at=now()){
 tx(s,()=>{
  s.run("INSERT OR IGNORE INTO crm_deals(id,contact,title,stage,value,notes,updated) SELECT 'lead:'||l.contact,l.contact,substr(COALESCE(NULLIF(l.requirement,''),'Service enquiry'),1,160),'new',0,'',l.updated FROM leads l JOIN contacts c ON c.id=l.contact WHERE c.channel IN ('qr','wa')");
  for(const b of s.all("SELECT * FROM crm_bookings WHERE status='confirmed' AND reminded=0 AND remind_at<>'' AND remind_at<=? AND start>?",at,at)){
   const c=customer(s,b.contact);if(c.channel==='qr'&&crmConsent(s,c.id))draft(s,'booking:'+b.id,c.id,'Reminder: '+b.title+' on '+new Date(b.start).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})+' IST. Please contact our team if you need to reschedule.','booking');
   s.run('UPDATE crm_bookings SET reminded=1 WHERE id=?',b.id);
  }
  for(const c of s.all("SELECT * FROM crm_campaigns WHERE status='scheduled' AND due<=? LIMIT 20",at)){
   for(const id of JSON.parse(c.recipients))if(crmConsent(s,id))draft(s,'campaign:'+c.id+':'+id,id,c.body,'campaign');
   s.run("UPDATE crm_campaigns SET status='reviewed_queue',updated=? WHERE id=?",at,c.id);
  }
 });
}
export function crmCanApprove(s,message){
 const j=s.get('SELECT * FROM crm_jobs WHERE message=?',message);
 if(!j)return true;
 if(j.kind==='campaign'||j.kind==='booking')return crmConsent(s,j.contact);
 return true;
}
export function registerCRM(app,s,isInternal){
 app.get('/api/crm/public-catalogue',(_q,r)=>r.json({products:s.all('SELECT name,sku,description,price FROM crm_products WHERE active=1 ORDER BY name'),resources:s.all('SELECT id,name FROM crm_resources ORDER BY name'),reserved:s.all("SELECT resource,start,end FROM crm_bookings WHERE status='confirmed' AND end>? ORDER BY start",now()),currency:'INR',priceUnit:'paise'}));
 const clean=(v,max)=>{const value=text(v,max,true);if(isInternal(value))throw Error('Enter customer-facing text only.');return value};
 const route=(path,fn)=>app.post('/api/crm/'+path,(q,r)=>{try{r.json(tx(s,()=>fn(q.body||{})))}catch(e){r.status(400).json({error:e.message})}});
 app.get('/api/crm',(_q,r)=>r.json({contacts:s.all("SELECT c.id,c.name,c.channel,c.updated,COALESCE(x.tags,'[]') tags,x.assignee,COALESCE(x.consent,0) consent,x.consent_at FROM contacts c LEFT JOIN crm_contacts x ON x.id=c.id WHERE c.channel IN ('qr','wa','sandbox') ORDER BY c.updated DESC"),members:s.all('SELECT * FROM crm_members ORDER BY name'),deals:s.all('SELECT * FROM crm_deals ORDER BY updated DESC'),products:s.all('SELECT * FROM crm_products ORDER BY name'),orders:s.all('SELECT * FROM crm_orders ORDER BY updated DESC'),resources:s.all('SELECT * FROM crm_resources ORDER BY name'),bookings:s.all('SELECT * FROM crm_bookings ORDER BY start'),campaigns:s.all('SELECT * FROM crm_campaigns ORDER BY due DESC'),rules:s.all('SELECT * FROM crm_rules ORDER BY updated DESC'),jobs:s.all('SELECT j.*,m.state FROM crm_jobs j JOIN messages m ON m.id=j.message ORDER BY j.created DESC LIMIT 100')}));
 route('members',b=>{const id=b.id?found(s,'crm_members',b.id).id:randomUUID();s.run('INSERT INTO crm_members VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,active=excluded.active',id,text(b.name,100,true),b.active===false?0:1);return{id}});
 route('contacts',b=>{const c=customer(s,b.id),old=s.get('SELECT * FROM crm_contacts WHERE id=?',c.id);const assignee=b.assignee?found(s,'crm_members',b.assignee).id:null;
  if(!Array.isArray(b.tags)||b.tags.length>20)throw Error('Enter up to 20 tags.');const tags=[...new Set(b.tags.map(t=>text(t,40,true)))];
  if(b.consent===true&&c.channel!=='qr')throw Error('Campaign consent is only supported for known QR contacts.');
  const consent=b.consent===true?1:0;if(consent&&!old?.consent&&b.confirmConsent!==true)throw Error('Confirm the customer explicitly opted in.');
  s.run('INSERT INTO crm_contacts VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET assignee=excluded.assignee,tags=excluded.tags,consent=excluded.consent,consent_at=excluded.consent_at,updated=excluded.updated',c.id,assignee,JSON.stringify(tags),consent,consent?(old?.consent_at||now()):null,now());if(!consent)revokeCRMConsent(s,c.id);return{id:c.id}});
 route('deals',b=>{const c=customer(s,b.contact),id=b.id?found(s,'crm_deals',b.id).id:randomUUID();s.run('INSERT INTO crm_deals VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,stage=excluded.stage,value=excluded.value,notes=excluded.notes,updated=excluded.updated',id,c.id,text(b.title,160,true),choice(b.stage,stages),number(b.value??0),text(b.notes??'',3000),now());return{id}});
 route('products',b=>{const id=b.id?found(s,'crm_products',b.id).id:randomUUID(),name=text(b.name,160,true),sku=text(b.sku??'',80),description=text(b.description??'',3000),price=number(b.price),active=b.active===false?0:1,payment=text(b.payment??'',1000);if(payment){const u=new URL(payment);if(u.protocol!=='https:'||u.username||u.password)throw Error('Payment link must use HTTPS.');}
  s.run('INSERT INTO crm_products VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,sku=excluded.sku,description=excluded.description,price=excluded.price,payment=excluded.payment,active=excluded.active,updated=excluded.updated',id,name,sku,description,price,payment,active,now());
  s.run("INSERT INTO knowledge(id,url,text,updated,approved,title,kind,keywords) VALUES(?,'manual',?,?,?,?, 'product',?) ON CONFLICT(id) DO UPDATE SET text=excluded.text,updated=excluded.updated,approved=excluded.approved,title=excluded.title,keywords=excluded.keywords",'crm-product-'+id,name+'\n'+description+'\nListed unit price: INR '+(price/100).toFixed(2)+'. Confirm taxes, stock and delivery with staff.',now(),active,name,sku);return{id}});
 route('orders',b=>{if(b.id){const o=found(s,'crm_orders',b.id);s.run('UPDATE crm_orders SET status=?,updated=? WHERE id=?',choice(b.status,['draft','confirmed','closed','cancelled']),now(),o.id);if(b.status==='cancelled')s.run("UPDATE messages SET state='rejected' WHERE state IN ('review','pending') AND id IN (SELECT message FROM crm_jobs WHERE id=?)",'order:'+o.id);return{id:o.id}}
  const c=customer(s,b.contact),p=found(s,'crm_products',b.product),id=randomUUID(),q=number(b.quantity,1,10000);if(!p.active)throw Error('Product is inactive.');
  s.run("INSERT INTO crm_orders VALUES(?,?,?,?,?,?,?,'draft',?)",id,c.id,p.id,p.name,q,p.price,p.payment,now());return{id}});
 route('order-draft',b=>{const o=found(s,'crm_orders',b.id);if(o.status==='cancelled')throw Error('Order cancelled.');const body='Order summary: '+o.item+' × '+o.quantity+'. Listed total: INR '+(o.quantity*o.unit_price/100).toFixed(2)+'. Taxes, availability and delivery are subject to team confirmation.'+(o.payment?' Payment link: '+o.payment:'');return{created:draft(s,'order:'+o.id,o.contact,body,'order')}});
 route('resources',b=>{const id=b.id?found(s,'crm_resources',b.id).id:randomUUID();s.run('INSERT INTO crm_resources VALUES(?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name',id,text(b.name,100,true));return{id}});
 route('bookings',b=>{const old=b.id?found(s,'crm_bookings',b.id):null,id=old?.id||randomUUID(),c=customer(s,b.contact),res=found(s,'crm_resources',b.resource),start=date(b.start),end=date(b.end),status=choice(b.status,['requested','confirmed','cancelled','completed']),remind=b.remind_at?date(b.remind_at):'';if(end<=start||remind&&remind>=start)throw Error('End must follow start; reminder must precede start.');if(status==='confirmed'&&s.get("SELECT id FROM crm_bookings WHERE resource=? AND id<>? AND status='confirmed' AND start<? AND end>?",res.id,id,end,start))throw Error('This resource already has a confirmed booking in that time.');
  s.run('INSERT INTO crm_bookings(id,contact,resource,title,start,end,status,remind_at,updated) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET resource=excluded.resource,title=excluded.title,start=excluded.start,end=excluded.end,status=excluded.status,remind_at=excluded.remind_at,updated=excluded.updated',id,c.id,res.id,text(b.title,160,true),start,end,status,remind,now());if(old&&(old.start!==start||old.end!==end||old.title!==b.title||status!=='confirmed'))s.run("UPDATE messages SET state='rejected' WHERE state IN ('review','pending') AND id IN (SELECT message FROM crm_jobs WHERE id=?)",'booking:'+id);return{id}});
 route('campaigns',b=>{const title=text(b.title,160,true),body=clean(b.body,1200),due=date(b.due),contacts=opted(s);if(!Array.isArray(b.recipients)||!b.recipients.length||b.recipients.length>100||b.recipients.some(id=>!contacts.includes(id)))throw Error('Select up to 100 explicitly opted-in QR contacts.');const id=randomUUID();s.run("INSERT INTO crm_campaigns VALUES(?,?,?,?,'scheduled',?,?)",id,title,body,due,JSON.stringify([...new Set(b.recipients)]),now());return{id}});
 route('campaign-cancel',b=>{const c=found(s,'crm_campaigns',b.id);s.run("UPDATE crm_campaigns SET status='cancelled',updated=? WHERE id=?",now(),c.id);s.run("UPDATE messages SET state='rejected' WHERE state IN ('review','pending') AND id IN (SELECT message FROM crm_jobs WHERE id LIKE ?)",'campaign:'+c.id+':%');return{id:c.id}});
 route('rules',b=>{const id=b.id?found(s,'crm_rules',b.id).id:randomUUID();s.run('INSERT INTO crm_rules VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET trigger=excluded.trigger,reply=excluded.reply,enabled=excluded.enabled,updated=excluded.updated',id,text(b.trigger,160,true),clean(b.reply,1200),b.enabled===true?1:0,now());return{id}});
}
