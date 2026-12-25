// Local, read-only MCP stdio bridge, legacy 2025-06-18 protocol.
// Never exposes private customer details, tools for sending messages, or write actions.
import {createInterface} from 'node:readline';
const version='2025-06-18';
const token=process.env.ADMIN_TOKEN;
const port=Number(process.env.PORT||3035);
if(!token||token.length<16||!Number.isInteger(port)||port<1||port>65535){console.error('Configure local Hub ADMIN_TOKEN and PORT.');process.exit(1)}
const tool={name:'crm_catalogue_and_schedule',description:'Read published catalogue prices in INR paise, calendar resources and reserved time ranges. Does not guarantee availability, confirm bookings or expose customer details.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}};
const output=obj=>process.stdout.write(JSON.stringify(obj)+'\n');
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
 let req;try{req=JSON.parse(line)}catch{output({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}});continue}
 if(req.id===undefined)continue;
 const respond=result=>output({jsonrpc:'2.0',id:req.id,result});
 const error=(code,message)=>output({jsonrpc:'2.0',id:req.id,error:{code,message}});
 if(req.jsonrpc!=='2.0'){error(-32600,'Invalid request');continue}
 if(req.method==='initialize'){respond({protocolVersion:version,capabilities:{tools:{}},serverInfo:{name:'nx-agent-hub-crm',version:'1.8.0'}});continue}
 if(req.method==='ping'){respond({});continue}
 if(req.method==='tools/list'){respond({tools:[tool]});continue}
 if(req.method==='tools/call'){
  if(req.params?.name!==tool.name){error(-32602,'Unknown tool');continue}
  try{const r=await fetch('http://127.0.0.1:'+port+'/api/crm/public-catalogue',{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error();respond({content:[{type:'text',text:JSON.stringify(await r.json())}]})}catch{respond({isError:true,content:[{type:'text',text:'Local Hub is unavailable or authentication failed.'}]})}
  continue
 }
 error(-32601,'Method not found');
}
