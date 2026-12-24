import { createApp } from './app.mjs';
const {app,s,drain,runSync}=createApp();
const port=Number(process.env.PORT||3035);
app.listen(port,process.env.HOST||'127.0.0.1',()=>console.log('NX Agent Hub listening on port '+port));
setInterval(()=>drain({force:false}).catch(()=>console.error('Queue processing failed')),400);
// Auto-refresh public website facts, not automatic approval. Changed records stay in review.
if(process.env.KNOWLEDGE_AUTO_SYNC!=='false'){
 const sync=()=>{if(Date.now()-new Date(s.setting('knowledgeLastSync')||0).getTime()>86400000)runSync().then(r=>console.log('Website sync:',JSON.stringify(r))).catch(()=>console.error('Website sync failed'));};
 setTimeout(sync,1500);setInterval(sync,60*60*1000);
}
