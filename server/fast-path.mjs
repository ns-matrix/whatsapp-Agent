import {nextQuestion} from './service-workflow.mjs';
// Conservative local business workflow. No guessed business facts, prices, stock or coverage.
const clean=t=>t.trim().replace(/[.!?]+$/,'').trim();
const greeting=/^(?:hi+|hello+|hey+|namaste|नमस्ते|good morning|good evening|good afternoon)$/i;
const acknowledgement=/^(?:ok(?:ay)?|thanks|thank you|thx|ठीक है|धन्यवाद|shukriya)$/i;
const product=/\b(?:fire\s+extinguishers?|extinguishers?|fire\s+al{1,2}arms?(?:\s+(?:setup|installation|system))?|fire\s+hydrants?|fire\s+sprinklers?|fire\s+suppression(?:\s+system)?|water\s+spray(?:\s+system)?|AMC|annual maintenance)\b/i;
const request=/^(?:(?:i|we)\s+(?:need|want|require|would like)|(?:please\s+)?(?:send|share|provide|give)\s+(?:me\s+)?|(?:need|want|require|quotation|quote|estimate)\b)/i;
const hand=/\b(?:speak to (?:your|the) team|call me|human agent|talk to (?:your|the) team)\b/i;
const quantity=/\b\d{1,6}\s*(?:fire\s+extinguishers?|extinguishers?|units?|pcs|pieces?|detectors?|systems?)\b/i;
export function explicitEnquiry(text){
 // Split camel-case boundary for classification only; evidence is always taken from the raw inbound text.
 const normalized=text.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^(?:hello|hi|hey)\s*(?=I\s|we\s)/i,'').trim();
 const service=normalized.match(product)?.[0],amount=normalized.match(quantity)?.[0];
 if(!service||!request.test(normalized))return null;
 const body=normalized.replace(hand,'').trim();
 const simple=/^(?:(?:i|we)\s+(?:need|want|require|would like)\s+|(?:please\s+)?(?:send|share|provide|give)\s+(?:me\s+)?|(?:need|want|require)\s+)?(?:(?:a\s+)?(?:quotation|quote|estimate)\s+(?:for\s+)?)?(?:\d{1,6}\s+)?(?:fire\s+extinguishers?|extinguishers?|fire\s+al{1,2}arms?(?:\s+(?:setup|installation|system))?|fire\s+hydrants?|fire\s+sprinklers?|fire\s+suppression(?:\s+system)?|water\s+spray(?:\s+system)?|AMC|annual maintenance)(?:\s+(?:please|setup|installation))?[.!?]*$/i.test(body);
 return {simple,details:{service,requirement:body.slice(0,200),...(amount?{quantity:amount}:{})},quote:/\b(?:quotation|quote|estimate)\b/i.test(normalized)};
}
export function fastPath(text,memory,hasPrior,lastQuestion=''){
 const lines=text.split('\n').map(clean).filter(Boolean);
 if(lines.length&&lines.every(x=>greeting.test(x))){if(lines.every(x=>/^(?:namaste|नमस्ते)$/i.test(x)))return {reply:hasPrior?'Namaste! Kaise madad kar sakte hain?':'Namaste! Main Karma Fire ka AI assistant hoon. Kaise madad kar sakta hoon?',intent:'greeting',language:'Hinglish'};return {reply:hasPrior?'Hi! How can I help you today?':'Hello! I’m the Karma Fire AI assistant. How can I help you?',intent:'greeting',language:'English'};}
 if(lines.length&&lines.every(x=>acknowledgement.test(x)))return {ignore:true,intent:'acknowledgement'};
 const parts=lines.filter(x=>!greeting.test(x)&&!acknowledgement.test(x));
 if(!parts.length)return null;
 const e=explicitEnquiry(parts[0]);
 if(parts.length>1&&!e?.simple)return null;
 const enabled=new Set(memory.fields.map(x=>x.key));
 // Only a clearly labelled field answer in an active enquiry may take this path.
 let name=parts[0].match(/^my name is ([\p{L}][\p{L} .'-]{1,55})$/iu);
 const bare=parts[0];
 if(/^(?:what|what do you mean|kya|matlab|sorry)$/i.test(bare)&&/may i have your name|asking for your name|what(?:'s| is) your name/i.test(lastQuestion))return {reply:'I’m asking for your name so our team can identify your quotation enquiry.',intent:'follow_up',language:'English'};
 if(/^(?:what|what do you mean|kya|matlab|sorry)$/i.test(bare)&&/which area is the site in/i.test(lastQuestion))return {reply:'Which city or locality is the site where you need the service?',intent:'follow_up',language:'English'};
 if(!name&&/may i have your name|asking for your name|what(?:'s| is) your name|could you (?:share|tell me) your name/i.test(lastQuestion)&&/^[\p{L}][\p{L}'’-]{1,24}(?: [\p{L}][\p{L}'’-]{1,24}){0,2}$/u.test(bare)&&!text.includes('?')&&!/\b(?:what|why|how|yes|no|ok|please|need|want|help|sir|madam|hello|hi|hello|sorry|good|morning|thanks|thank|call|price|quote|fire|alarm|location|address|where|when|who|later|none|unknown|not|don't|do|you|can|team|company|kya|kaun|nahi|haan|kyu|from|located|site|area|city)\b/i.test(bare))name=[bare,bare];
 let site=parts[0].match(/^(?:site (?:is |at )|site location: ?|location: ?|from )([\p{L}][\p{L}\p{N} ,.'-]{1,70})$/iu);
 if(!site&&/which area is the site in|which city or locality is the site/i.test(lastQuestion)&&/^[\p{L}][\p{L} .'-]{1,45}$/u.test(bare)&&!text.includes('?')&&!/\b(?:what|why|how|yes|no|ok|please|need|want|help|hello|hi|sorry|thanks|thank|call|price|quote|fire|alarm|where|when|who|later|none|unknown|not|do|you|can|team|company|kya|kaun|nahi|haan|kyu|from|located|site|area|city)\b/i.test(bare))site=[bare,bare];
 if(!e?.simple){
  if(parts.length!==1||!['collecting','ready_for_review'].includes(memory.stage))return null;
  const service=/which product or service do you need/i.test(lastQuestion)&&!bare.includes('?')&&bare.match(product)?.[0];
  const scope=/specific requirement or scope/i.test(lastQuestion)&&!text.includes('?')&&/\b(?:need|want|install|setup|replace|repair|maintenance|building|floor|units?|extinguishers?|alarm|system)\b/i.test(bare)?bare:null;
  if(!name&&!site&&!service&&!scope)return null;
  const key=name?'customerName':site?'siteLocation':service?'service':'requirement',value=name||site?(name||site)[1]:service||scope;
  if(!enabled.has(key))return null;
  const details={[key]:value};
  const next=nextQuestion(memory,details);
  return {reply:'Thank you. I’ve noted that. '+(next||'Our team can review your enquiry and confirm the next steps.'),intent:'follow_up',language:'English',lead:true,details,nextAction:next};
 }
 // Only merge additional labelled answers, and never discard an unhandled question.
 const extra={};
 for(const part of parts.slice(1)){
  const n=part.match(/^my name is ([\p{L}][\p{L} .'-]{1,55})$/iu),site=part.match(/^(?:site (?:is |at )|site location: ?|location: ?|from )([\p{L}][\p{L}\p{N} ,.'-]{1,70})$/iu);
  if(n)extra.customerName=n[1];else if(site)extra.siteLocation=site[1];else return null;
 }
 const details={...e.details,...extra};
 const missing=nextQuestion(memory,details)||'Our team can review your enquiry and confirm the next steps.';
 return {reply:(e.quote?'I can record your quotation request for ':'I can record your enquiry about ')+(e.details.quantity||e.details.service)+'. '+missing,intent:e.quote?'quotation':'service_enquiry',language:'English',lead:true,details,nextAction:missing};
}
