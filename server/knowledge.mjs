import { load } from 'cheerio';
import { createHash,randomUUID } from 'node:crypto';
import { now } from './core.mjs';
const origin='https://karmafireprotection.com';
const allowed=u=>u.protocol==='https:'&&['karmafireprotection.com','www.karmafireprotection.com'].includes(u.hostname)&&!u.username&&!u.password&&!u.port;
const clean=t=>String(t||'').replace(/\s+/g,' ').trim();
const serviceTitles=/fire\s+(hydrant|alarm|sprinkler|suppression)|installation\s*&?\s*commissioning|maintenance\s*&?\s*inspection/i;
export function saveManual(s,input,id){
 const title=clean(input.title).slice(0,180),text=String(input.text||'').trim().slice(0,12000),kind=input.kind;
 if(!title||!text||!['service','product','faq','policy','company'].includes(kind))throw Error('Title, type and description are required.');
 const keywords=clean(input.keywords).slice(0,500),approved=input.approved===true?1:0;
 const key=id||'manual-'+randomUUID();
 if(id&&!s.get("SELECT id FROM knowledge WHERE id=? AND id LIKE 'manual-%'",id))throw Error('Only manually created entries can be edited.');
 s.run('INSERT INTO knowledge(id,url,text,updated,approved,title,kind,keywords) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET text=excluded.text,updated=excluded.updated,approved=excluded.approved,title=excluded.title,kind=excluded.kind,keywords=excluded.keywords',key,'manual',text,now(),approved,title,kind,keywords);
 s.log('knowledge.saved',kind);return key;
}
export async function syncWebsite(s,fetcher=fetch){
 const visited=new Set(),queue=[origin+'/'];let pages=0,chunks=0,failed=0,services=0;
 while(queue.length&&visited.size<15){
  const url=queue.shift();if(visited.has(url))continue;visited.add(url);
  try{
   const response=await fetcher(url,{redirect:'manual',signal:AbortSignal.timeout(12000),headers:{'User-Agent':'NXAgentHub/1.1 (owner knowledge sync)'}});
   if(response.status>=300&&response.status<400){const next=new URL(response.headers.get('location'),url);if(allowed(next))queue.unshift(next.href);continue;}
   if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))throw Error('Not HTML');
   const reader=response.body.getReader();let bytes=0,parts=[];while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>1500000){await reader.cancel();throw Error('Page too large');}parts.push(Buffer.from(value));}
   const $=load(Buffer.concat(parts).toString());$('script,style,noscript').remove();
   $('a[href]').each((_,a)=>{try{const u=new URL($(a).attr('href'),url);u.hash='';u.search='';if(u.pathname==='/index.html')u.pathname='/';if(allowed(u)&&!visited.has(u.href)&&!queue.includes(u.href)&&!(/admin|login|logout|cart|checkout|\.(pdf|png|jpg|zip)$/i.test(u.pathname)))queue.push(u.href);}catch{}});
   const contacts=[...new Set($('a[href^="tel:"],a[href^="mailto:"]').map((_,el)=>clean($(el).attr('href')?.replace(/^(tel:|mailto:)/,''))).get().filter(Boolean))];
   $('nav,footer,header,form,button,[role=dialog],.material-symbols-outlined').remove();
   const main=$('main').length?$('main').first():$('body');
   const entries=[],titles=new Set();
   main.find('h1,h2,h3,h4').each((_,h)=>{
    const title=clean($(h).text()),description=clean($(h).parent().find('p').first().text());
    if(title&&description.length>40&&!titles.has(title.toLowerCase())){
     titles.add(title.toLowerCase());const kind=serviceTitles.test(title)?'service':'website';
     entries.push({title,text:title+' — '+description,kind,keywords:title});if(kind==='service')services++;
    }
   });
   const t=clean(main.text());if(t.length<50)continue;pages++;
   if(contacts.length)entries.push({title:'Company contact',text:'Public website contact: '+contacts.join(' | '),kind:'website',keywords:'contact phone email'});
   // Preserve paragraphs if headings are absent; avoid duplicate desktop/mobile layouts.
   if(!entries.length)for(let i=0;i<t.length;i+=950){const piece=t.slice(i,i+1100);if(piece.length>=50)entries.push({title:'Website overview',text:piece,kind:'website',keywords:''});}
   const existing=s.all("SELECT id FROM knowledge WHERE url=? AND id NOT LIKE 'manual-%'",url),seen=new Set();
   for(const e of entries){const id=createHash('sha256').update(url+'\n'+e.text).digest('hex');seen.add(id);s.run('INSERT OR IGNORE INTO knowledge(id,url,text,updated,approved,title,kind,keywords) VALUES(?,?,?,?,0,?,?,?)',id,url,e.text,now(),e.title,e.kind,e.keywords);chunks++;}
   // Only replace old excerpts after a successful nonempty fetch; changed content requires review.
   if(seen.size)for(const row of existing)if(!seen.has(row.id))s.run('DELETE FROM knowledge WHERE id=?',row.id);
  }catch{failed++;}
 }
 if(pages>0)s.set('knowledgeLastSync',now());s.log('knowledge.sync',`${pages} pages, ${chunks} chunks, ${services} services, ${failed} errors`);return {pages,chunks,services,failed};
}
