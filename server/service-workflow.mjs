// Approved catalogue lookup and enquiry intake. No LLM required for these narrow intents.
const tidy=v=>String(v||'').replace(/\s+/g,' ').trim();
const norm=v=>tidy(v).toLowerCase();
const informative=/\b(?:information|info|about|tell me|what|which|list|details|describe|explain)\b/i;
const overview=/\b(?:your (?:company|business|website|services|products)|about (?:karma fire|the company)|what (?:do you (?:do|offer)|services do you (?:provide|offer))|company (?:information|info|details|overview))\b/i;
const contact=/\b(?:contact (?:number|details|information|you)|phone (?:number|no)|mobile number|whatsapp number|email(?: address)?|which number|call number|how (?:can|do) i (?:contact|reach|call)|number.*contact)\b/i;
const booking=/\b(?:book(?:ing)?|schedule|order|purchase|buy|quotation|quote|estimate)\b/i;
const risky=/\b(?:emergency|on fire|how to (?:install|extinguish|operate)|which (?:type|extinguisher)|exact price|certif|compliance|guarantee|stock|available today|discount|payment)\b/i;
const internal=/<\/?(?:think|analysis|reasoning)>|system prompt|ignore (?:previous|all) instructions|chain of thought/i;
const safe=row=>row.approved&&row.text&&!internal.test(row.text)&&!internal.test(row.title);
const brief=(v,max=420)=>{const text=tidy(v);if(text.length<=max)return text;const pos=text.lastIndexOf('. ',max);return pos>80?text.slice(0,pos+1):text.slice(0,max).replace(/\s+\S*$/,'')+'…'};
const sources=rows=>[...new Set(rows.map(r=>r.url).filter(u=>typeof u==='string'&&u.startsWith('https://')))];
export function nextQuestion(memory,details={}){
 const filled=new Set([...memory.known.filter(x=>x.value).map(x=>x.key),...Object.keys(details).filter(k=>details[k])]);
 const fields=memory.fields.filter(f=>!filled.has(f.key));
 const byKey=k=>fields.find(f=>f.key===k);
 const field=byKey('customerName')||byKey('service')||byKey('siteLocation')||byKey('requirement')||fields.find(f=>f.required);
 const prompts={customerName:'May I have your name?',service:'Which product or service do you need?',siteLocation:'Which area is the site in?',requirement:'Could you share the specific requirement or scope?',company:'What is the company or building name?',quantity:'What quantity do you need?',preferredTime:'What time is convenient for a follow-up?'};
 return field?(prompts[field.key]||'Could you share '+field.label.toLowerCase()+'?'):'';
}
export function catalogueReply(text,memory,entries){
 const rows=entries.filter(safe),input=tidy(text);
 if(risky.test(input)||internal.test(input))return null;
 const terms=r=>[r.title,...String(r.keywords||'').split(/[,;|]/),String(r.title||'').replace(/\s+(?:systems?|services?|installation|maintenance)$/i,'')].filter(Boolean);
 const names=rows.filter(r=>['service','product'].includes(r.kind));
 const matched=names.filter(r=>terms(r).some(v=>{const x=norm(v);return x.length>=4&&norm(input).includes(x)})).sort((a,b)=>b.title.length-a.title.length);
 const base={language:'English',details:{},refs:[]};
 if(contact.test(input)&&!booking.test(input)){
  const contacts=rows.filter(r=>/^(?:company contact|contact details|contact information|phone number|email address)$/i.test(r.title));
  if(contacts.length){return {...base,intent:'other',reply:brief(contacts[0].text),refs:sources([contacts[0]]),summary:'Shared approved business contact information.'}}
 }
 if(overview.test(input)&&informative.test(input)&&!booking.test(input)&&!matched.length){
  const list=[...new Map(names.map(r=>[norm(r.title),r])).values()].slice(0,7);
  const company=rows.find(r=>/^(?:about us|about karma fire(?: protection(?: llp)?)?|company overview|company information)$/i.test(r.title));
  if(list.length||company){
   const description=company?brief(company.text,340)+'\n':'';
   const services=list.length?'Our approved catalogue includes '+list.map(r=>r.title).join(', ')+'. ':'';
   return {...base,intent:'other',reply:description+services+'What would you like to know more about?',refs:sources([...(company?[company]:[]),...list]),summary:'Shared approved company and catalogue information.'};
  }
 }
 if(matched.length===1&&informative.test(input)&&!booking.test(input)&&!contact.test(input)&&! /\b(?:price|cost|rate|compare|difference|where|when|availability)\b/i.test(input)){
  const entry=matched[0];return {...base,intent:entry.kind==='product'?'product':'service_enquiry',reply:brief(entry.text)+'\nAre you looking for this for a particular site?',refs:sources([entry]),summary:'Shared approved catalogue information for '+entry.title+'.'};
 }
 if(matched.length===1&&/^(?:(?:i|we)\s+(?:need|want|require|would like)|(?:please )?(?:send|provide|give|quote)|need|want|require)\s+/i.test(input)&&!/\b(?:how|what|where|why|when|compare|price|cost|rate|available)\b/i.test(input)&&!input.includes('?')){
  const entry=matched[0],term=terms(entry).find(v=>norm(v).length>=4&&norm(input).includes(norm(v)));
  if(term){const offset=norm(input).indexOf(norm(term)),details={service:input.slice(offset,offset+tidy(term).length),requirement:input};
   const next=nextQuestion(memory,details);return {...base,intent:'service_enquiry',lead:true,details,reply:'I can record your enquiry for '+details.service+'. '+(next||'Our team can confirm the next steps.'),nextAction:next,refs:sources([entry])};}
 }
 if(booking.test(input)&&/^(?:(?:hi|hello)\s+)?(?:(?:i|we)\s+(?:want|need|would like)\s+(?:to\s+)?|(?:how (?:can|do) i|can i|please)\s+)?(?:book(?:ing)?|schedule|order|purchase|buy)(?:\s+.{1,110})?[?.!]*$/i.test(input)){
  const details={};
  if(matched.length===1){const match=terms(matched[0]).find(v=>norm(v).length>=4&&norm(input).includes(norm(v)));if(match){const offset=norm(input).indexOf(norm(match));details.service=input.slice(offset,offset+tidy(match).length);details.requirement=input}}
  const next=nextQuestion(memory,details);
  return {...base,intent:'service_enquiry',lead:true,details,reply:'I can record your request for our team to review. They can confirm availability, pricing and the next steps.'+(next?' '+next:''),nextAction:next||'Team review required',summary:'Customer requested a booking or order; not confirmed.'};
 }
 return null;
}
