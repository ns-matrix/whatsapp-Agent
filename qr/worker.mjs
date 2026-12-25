// Optional unofficial WhatsApp Web adapter for authorized test accounts.
import wa from 'whatsapp-web.js';
import qr from 'qrcode-terminal';
const env=process.env;
if(env.QR_ENABLED!=='true'||!env.ADMIN_TOKEN)throw Error('QR_ENABLED=true and ADMIN_TOKEN required');
const base=env.HUB_URL||'http://127.0.0.1:3035';
async function post(path,body={}){
 const r=await fetch(base+'/api/qr/'+path,{method:'POST',headers:{Authorization:'Bearer '+env.ADMIN_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Hub HTTP '+r.status);return r.json();
}
const puppeteer=env.QR_CHROMIUM_PATH?{executablePath:env.QR_CHROMIUM_PATH,args:env.QR_CHROMIUM_NO_SANDBOX==='true'?['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage']:[]}:undefined;
const client=new wa.Client({authStrategy:new wa.LocalAuth({dataPath:env.QR_SESSION_PATH||'.session'}),...(puppeteer?{puppeteer}:{})});
let status='connecting',busy=false,live=false;
const incoming=new Map(),outgoing=new Map(),acks=new Map(),results=new Map(),botIds=new Set();
const push=(map,key,value)=>{map.set(key,value);if(map.size>500)map.delete(map.keys().next().value)};
client.on('qr',code=>{status='pairing';console.log('Scan using a dedicated WhatsApp test account:');qr.generate(code,{small:true});});
client.on('ready',()=>{status='ready';console.log('QR adapter connected. Live delivery controlled by dashboard.');});
client.on('disconnected',reason=>{status='offline';console.log('QR adapter disconnected:',String(reason));});
client.on('auth_failure',()=>{status='offline';console.log('QR authentication failed; restart and pair again.');});
async function payload(m,external){
 const id=m.id?._serialized;if(!id||!/^\d+@(?:c\.us|lid)$/.test(external)||m.isStatus||m.broadcast)return null;
 const type=m.type||'chat',body=type==='chat'?m.body:type==='location'?'[Shared location pin]':'[Attachment: '+type+']'+(m.body?' '+m.body:'');
 if(!body?.trim())return null;
 let name,quoteId='',quoteText='';
 try{if(!m.fromMe){const contact=await m.getContact();name=contact?.pushname||contact?.name;}}catch{}
 if(m.hasQuotedMsg)try{const q=await m.getQuotedMessage();if(q){quoteId=q.id?._serialized||'';quoteText=q.type==='chat'?String(q.body||'').slice(0,500):'[Attachment: '+q.type+']';}}catch{}
 return {external,id,body:body.slice(0,8000),name,type,timestamp:m.timestamp,quoteId,quoteText,...(type==='location'?{lat:m.location?.latitude,lng:m.location?.longitude}:{})};
}
client.on('message',async m=>{if(m.fromMe)return;try{const p=await payload(m,m.from);if(p)push(incoming,p.id,p)}catch{}});
client.on('message_create',async m=>{if(!m.fromMe)return;try{const p=await payload(m,m.to);if(p&&!botIds.has(p.id))push(outgoing,p.id,p)}catch{}});
client.on('message_ack',(m,ack)=>{if(m.fromMe&&m.id?._serialized&&/^\d+@(?:c\.us|lid)$/.test(m.to))push(acks,m.id._serialized,{id:m.id._serialized,ack});});
async function tick(){
 if(busy)return;busy=true;
 try{
  const h=await post('heartbeat',{status});if(live!==h.live){live=h.live;console.log('Live delivery:',live);}
  for(const [id,p] of results){await post('result',p);results.delete(id);}
  for(const [id,p] of Array.from(outgoing).slice(0,15)){if(!botIds.has(id))await post('outbound',p);outgoing.delete(id);}
  for(const [id,p] of Array.from(incoming).slice(0,15)){await post('inbound',p);incoming.delete(id);}
  for(const [id,p] of Array.from(acks).slice(0,30)){await post('ack',p);acks.delete(id);}
  if(status==='ready'&&live){
   const row=await post('claim');if(row){let ok=false,providerId='';try{const sent=await client.sendMessage(row.to,row.body,row.quoteId?{quotedMessageId:row.quoteId,ignoreQuoteErrors:false}:{});providerId=sent?.id?._serialized||'';ok=!!providerId;if(providerId){botIds.add(providerId);outgoing.delete(providerId);if(botIds.size>2000)botIds.delete(botIds.values().next().value);}}catch{}results.set(row.id,{id:row.id,ok,providerId});await post('result',results.get(row.id));results.delete(row.id);console.log(ok?'Reply accepted by WhatsApp Web.':'Delivery uncertain; inspect dashboard.');}
  }
 }catch{console.error('Hub unavailable or bridge request failed; retrying.');}finally{busy=false;}
}
const timer=setInterval(tick,1000);
async function stop(){clearInterval(timer);try{await client.destroy()}catch{}process.exit(0)}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
await client.initialize();
