// Narrow, evidence-preserving extraction for labelled fields and common customer spelling variants.
const compact=t=>String(t||'').trim();
const labelEnd='(?=\\s*(?:[,;]\\s*|\\band\\s+)?(?:my\\s+)?(?:location|site(?: location)?|city|area|requirement|quantity|company|name)\\s*(?:is|:|at\\b|=)|[;.\\n]|$)';
export function labelledFields(raw){
 const x=String(raw||''),out={};
 const name=x.match(new RegExp('\\b(?:my name is|name:)\\s*([\\p{L}][\\p{L} .’\\x27-]{1,55}?)'+labelEnd,'iu'));
 const site=x.match(/\b(?:(?:my\s+)?(?:location|site location|city|area)\s*(?:is|:|=)|site\s+(?:is|at)|i am from|i'm from|from)\s+([\p{L}][\p{L}\p{N} ,'’.-]{1,70}?)(?=\s*(?:[,;]\s*|\band\s+)(?:my\s+)?(?:name|requirement|company|quantity)\b|[;.\n?]|$)/iu);
 if(name&&!/\b(?:location|site|requirement|company|quantity)\s+(?:is|at)\b/i.test(name[1]))out.customerName=compact(name[1]);
 if(site&&!x.includes('?'))out.siteLocation=compact(site[1]);
 return out;
}
export const extinguisherMention=/\b(?:fire\s+(?:extinguishers?|exting(?:u|i)?sher|exentation|extentation|exstentation)|extinguishers?)\b/i;
const typo=/\bfire\s+(?:exentation|extentation|exstentation|exting(?:u|i)?sher)\b/i;
export const canonicalService=(value,evidence)=>extinguisherMention.test(value)&&typo.test(evidence)?'fire extinguisher':value;
export const isServiceEvidence=(value,body)=>/^fire extinguisher$/i.test(value)&&typo.test(body);
const known=(m,k)=>m.known.find(x=>x.key===k)?.value||'';
export function enquiryFollowup(text,memory,lastQuestion){
 const raw=compact(text),fields=labelledFields(raw),active=['collecting','ready_for_review'].includes(memory.stage);
 const oldService=known(memory,'service'),extinguisher=extinguisherMention.test(oldService)||/^fire extinguisher$/i.test(oldService);
 if(raw.includes('?'))return null;
 if(/^(?:i want|i need|we want)?\s*fiser estation[.!]*$/i.test(raw))return {reply:'Could you clarify — do you mean a fire extinguisher or another fire safety service?',intent:'other',language:'English'};
 const correction=raw.match(typo);
 if(correction&&(/^(?:(?:i|we)\s+(?:want|need)\s+)?fire\s+\S+\s*🧯?[.!]*$/iu.test(raw))){
  const details={...fields,service:'fire extinguisher'};
  const missing=!known(memory,'customerName')&&!fields.customerName?'May I have your name?':!known(memory,'siteLocation')&&!fields.siteLocation?'Which area is the site in?':'Do you need new supply, refilling, or maintenance?';
  return {reply:'I think you mean a fire extinguisher. '+missing,intent:'product',lead:true,details,nextAction:missing,language:'English'};
 }
 if(/^(?:i want|i need|we need)?\s*(?:help|assistance)[.!]*$/i.test(raw))return {reply:'Of course. What product or fire safety service do you need?',intent:'other',language:'English'};
 if(active&&Object.keys(fields).length){
  const service=oldService||fields.service,missing=!fields.customerName&&!known(memory,'customerName')?'May I have your name?':!service?'Which product or service do you need?':!fields.siteLocation&&!known(memory,'siteLocation')?'Which area is the site in?':extinguisher&&!known(memory,'requirement')?'Do you need new supply, refilling, or maintenance?':!known(memory,'requirement')?'Could you share the specific requirement or scope?':'';
  return {reply:'Thanks'+(fields.customerName?', '+fields.customerName:'')+'. '+(missing||'Our team can review your enquiry and confirm the next steps.'),intent:'follow_up',lead:true,details:fields,nextAction:missing,language:'English'};
 }
 if(active&&extinguisher&&/^(?:refill(?:ing)?|recharge|recharging|new supply|maintenance|AMC|servicing|replacement)[.!]*$/i.test(raw)){
  const details={requirement:raw.replace(/[.!]+$/,'')},missing=!known(memory,'customerName')?'May I have your name?':!known(memory,'siteLocation')?'Which area is the site in?':!known(memory,'quantity')?'How many extinguishers need this service?':'';
  return {reply:'Got it — '+details.requirement+' for your fire extinguisher(s). '+(missing||'Our team can review your request and confirm availability.'),intent:'service_enquiry',lead:true,details,nextAction:missing,language:'English'};
 }
 if(active&&extinguisher&&/how many extinguishers/i.test(lastQuestion)&&/^\d{1,5}(?:\s*(?:pcs|units|extinguishers?))?[.!]*$/i.test(raw)){
  return {reply:'Thank you. I’ve recorded the quantity for our team to review. They can confirm availability and pricing.',intent:'follow_up',lead:true,details:{quantity:raw.replace(/[.!]+$/,'')},nextAction:'Team review',language:'English'};
 }
 return null;
}
