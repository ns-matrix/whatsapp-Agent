import {lookup} from 'node:dns/promises';
import {request} from 'node:https';
import {isIP} from 'node:net';
import { load } from 'cheerio';
import { createHash,randomUUID } from 'node:crypto';
import { now } from './core.mjs';
const origin='https://karmafireprotection.com';
export function publicURL(value){
 const u=new URL(value);
 if(u.protocol!=='https:'||u.username||u.password||u.port||!u.hostname.includes('.')||isIP(u.hostname)||/^(localhost|.*\.(localhost|local|internal|test|invalid))$/i.test(u.hostname))throw Error('Enter a public HTTPS website URL.');
 u.hash='';u.search='';return u;
}
function publicIP(ip){const [a,b]=ip.split('.').map(Number);return a>0&&a<224&&a!==10&&a!==127&&!(a===169&&b===254)&&!(a===172&&b>=16&&b<=31)&&!(a===192&&[0,168].includes(b))&&!(a===100&&b>=64&&b<=127)&&!(a===198&&[18,19,51].includes(b))&&!(a===203&&b===0);}
async function pinnedFetch(url,opts){
 const u=publicURL(url),addresses=await lookup(u.hostname,{family:4,all:true});
 if(!addresses.length||addresses.some(x=>!publicIP(x.address)))throw Error('Private or reserved website address rejected');
 return new Promise((resolve,reject)=>{
  const req=request(u,{family:4,autoSelectFamily:false,lookup:(_h,_o,cb)=>cb(null,addresses[0].address,4),headers:opts.headers,signal:opts.signal},res=>{
   let count=0,parts=[];res.on('data',chunk=>{count+=chunk.length;if(count>1500000)req.destroy(Error('Page too large'));else parts.push(chunk)});res.on('error',reject);res.on('end',()=>{const headers=new Headers();for(const [k,v] of Object.entries(res.headers))if(v!=null)headers.set(k,Array.isArray(v)?v.join(', '):v);resolve(new Response([204,205,304].includes(res.statusCode)?null:Buffer.concat(parts),{status:res.statusCode,headers}));});
  });req.on('error',reject);req.end();
 });
}
const clean=t=>String(t||'').replace(/\s+/g,' ').trim();
const serviceTitles=/fire\s+(hydrant|alarm|sprinkler|suppression)|water\s+spray|installation\s*&?\s*commissioning|maintenance\s*&?\s*inspection/i;
export function saveManual(s,input,id){
 const title=clean(input.title).slice(0,180),text=String(input.text||'').trim().slice(0,12000),kind=input.kind;
 if(!title||!text||!['service','product','faq','policy','company'].includes(kind))throw Error('Title, type and description are required.');
 const keywords=clean(input.keywords).slice(0,500),approved=input.approved===true?1:0;
 const key=id||'manual-'+randomUUID();
 if(id&&!s.get("SELECT id FROM knowledge WHERE id=? AND id LIKE 'manual-%'",id))throw Error('Only manually created entries can be edited.');
 s.run('INSERT INTO knowledge(id,url,text,updated,approved,title,kind,keywords) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET text=excluded.text,updated=excluded.updated,approved=excluded.approved,title=excluded.title,kind=excluded.kind,keywords=excluded.keywords',key,'manual',text,now(),approved,title,kind,keywords);
 s.log('knowledge.saved',kind);return key;
}
export async function syncWebsite(s,fetcher=fetch,requested=origin+'/'){
 const start=publicURL(requested),host=start.hostname.replace(/^www\./,'');
 const allowed=u=>{try{return publicURL(u.href).hostname.replace(/^www\./,'')===host}catch{return false}};
 const loadPage=fetcher===fetch?pinnedFetch:fetcher;
 const visited=new Set(),queue=[start.href];let pages=0,chunks=0,failed=0,services=0;
 while(queue.length&&visited.size<15){
  const url=queue.shift();if(visited.has(url))continue;visited.add(url);
  try{
   const response=await loadPage(url,{redirect:'manual',signal:AbortSignal.timeout(12000),headers:{'User-Agent':'NXAgentHub/1.1 (owner knowledge sync)'}});
   if(response.status>=300&&response.status<400){const next=new URL(response.headers.get('location'),url);if(allowed(next))queue.unshift(next.href);continue;}
   if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))throw Error('Not HTML');
   const reader=response.body.getReader();let bytes=0,parts=[];while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>1500000){await reader.cancel();throw Error('Page too large');}parts.push(Buffer.from(value));}
   const $=load(Buffer.concat(parts).toString());$('script,style,noscript').remove();
   $('a[href]').each((_,a)=>{try{const u=new URL($(a).attr('href'),url);u.hash='';u.search='';if(u.pathname==='/index.html')u.pathname='/';if(allowed(u)&&!visited.has(u.href)&&!queue.includes(u.href)&&!(/admin|login|logout|cart|checkout|\.(pdf|png|jpg|zip)$/i.test(u.pathname)))queue.push(u.href);}catch{}});
   const contacts=[...new Set($('a[href^="tel:"],a[href^="mailto:"]').map((_,el)=>clean($(el).attr('href')?.replace(/^(tel:|mailto:)/,''))).get().filter(Boolean))];
   const addresses=[...new Set($('address,[itemprop="address"],footer p').map((_,el)=>clean($(el).text())).get().filter(t=>t.length>15&&t.length<400&&(/\b\d{6}\b/.test(t)||/\b(?:address|street|road|lane|building|office)\b/i.test(t))))];
   $('nav,footer,header,form,button,[role=dialog],.material-symbols-outlined').remove();
   const main=$('main').length?$('main').first():$('body');
   const entries=[],titles=new Set();
   main.find('h1,h2,h3,h4').each((_,h)=>{
    const title=clean($(h).text()),description=clean($(h).nextUntil('h1,h2,h3,h4').filter('p').first().text()||$(h).parent().find('p').first().text());
    if(title&&description.length>40&&!titles.has(title.toLowerCase())){
     titles.add(title.toLowerCase());const kind=serviceTitles.test(title)?'service':/\b(?:extinguishers?|detectors?|hose reels?|fire safety equipment)\b/i.test(title)?'product':'website';
     entries.push({title,text:title+' — '+description,kind,keywords:title});if(kind==='service')services++;
    }
   });
   const t=clean(main.text());if(t.length<50&&!contacts.length&&!addresses.length)continue;pages++;
   if(contacts.length)entries.push({title:'Company contact',text:'Public website contact: '+contacts.join(' | '),kind:'website',keywords:'contact phone email'});
   for(const address of addresses)entries.push({title:'Published contact address',text:address,kind:'company',keywords:'office address location contact'});
   // Preserve paragraphs if headings are absent; avoid duplicate desktop/mobile layouts.
   if(!entries.length)for(let i=0;i<t.length;i+=950){const piece=t.slice(i,i+1100);if(piece.length>=50)entries.push({title:'Website overview',text:piece,kind:'website',keywords:''});}
   else{
    // A heading card is not the whole page. Capture other substantive paragraphs too.
    const seenText=new Set(entries.map(e=>clean(e.text)));
    main.find('p,li').each((_,el)=>{if(entries.length>=60)return;const para=clean($(el).text());if(para.length<65||[...seenText].some(x=>x.includes(para)))return;seenText.add(para);entries.push({title:'Website detail',text:para.slice(0,1100),kind:'website',keywords:''});});
   }
   const existing=s.all("SELECT id FROM knowledge WHERE url=? AND id NOT LIKE 'manual-%'",url),seen=new Set();
   for(const e of entries){const id=createHash('sha256').update(url+'\n'+e.text).digest('hex');seen.add(id);s.run('INSERT OR IGNORE INTO knowledge(id,url,text,updated,approved,title,kind,keywords) VALUES(?,?,?,?,0,?,?,?)',id,url,e.text,now(),e.title,e.kind,e.keywords);chunks++;}
   // Only replace old excerpts after a successful nonempty fetch; changed content requires review.
   if(seen.size)for(const row of existing)if(!seen.has(row.id))s.run('DELETE FROM knowledge WHERE id=?',row.id);
  }catch{failed++;}
 }
 if(pages>0&&host==='karmafireprotection.com')s.set('knowledgeLastSync',now());s.log('knowledge.sync',`${pages} pages, ${chunks} chunks, ${services} services, ${failed} errors`);return {pages,chunks,services,failed};
}
