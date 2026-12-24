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
const client=new wa.Client({authStrategy:new wa.LocalAuth({dataPath:env.QR_SESSION_PATH||'.session'})});
let status='connecting',busy=false,live=false;
const incoming=new Map();
client.on('qr',code=>{status='pairing';console.log('Scan using a dedicated WhatsApp test account:');qr.generate(code,{small:true});});
client.on('ready',()=>{status='ready';console.log('QR adapter connected. Live delivery controlled by dashboard.');});
client.on('disconnected',reason=>{status='offline';console.log('QR adapter disconnected:',String(reason));});
client.on('auth_failure',()=>{status='offline';console.log('QR authentication failed; restart and pair again.');});
client.on('message',async m=>{
 if(m.fromMe||!/^\d+@(?:c\.us|lid)$/.test(m.from)||!m.id?._serialized)return;
 const body=m.type==='chat'?m.body:'[Unsupported attachment]';if(!body?.trim())return;
 let name;
 try{const contact=await m.getContact();name=contact?.pushname||contact?.name;}catch{}
 const payload={external:m.from,id:m.id._serialized,body,name};
 // Small transient retry queue; hub deduplicates by actual WhatsApp message ID.
 incoming.set(payload.id,payload);if(incoming.size>500)incoming.delete(incoming.keys().next().value);
 console.log('Private message received; forwarding to hub.');
});
async function tick(){
 if(busy)return;busy=true;
 try{
  const h=await post('heartbeat',{status});if(live!==h.live){live=h.live;console.log('Live delivery:',live);}
  for(const [id,payload] of Array.from(incoming).slice(0,15)){await post('inbound',payload);incoming.delete(id);}
  if(status==='ready'&&live){
   const row=await post('claim');if(row){let ok=false;try{await client.sendMessage(row.to,row.body);ok=true;}catch{}await post('result',{id:row.id,ok});console.log(ok?'Reply accepted by WhatsApp Web.':'Delivery uncertain; inspect dashboard.');}
  }
 }catch{console.error('Hub unavailable or bridge request failed; retrying.');}finally{busy=false;}
}
const timer=setInterval(tick,1500);
async function stop(){clearInterval(timer);try{await client.destroy()}catch{}process.exit(0)}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
await client.initialize();
