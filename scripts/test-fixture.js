// Reproducible fixtures come from the bundled content, never from live operational records.
function freshFixtureRuntime(root,tmp){
 const fs=require('fs'),path=require('path');fs.mkdirSync(path.join(tmp,'runtime'),{recursive:true});
 const c=JSON.parse(fs.readFileSync(path.join(root,'src/default-cms.json'),'utf8'));
 for(const key of ['users','applications','businessRequests','certificates','testResults','enquiries'])if(Array.isArray(c[key]))c[key]=[];
 delete c.authBootstrap;delete c.authSessions;delete c.sessions;
 fs.writeFileSync(path.join(tmp,'runtime/cms.json'),JSON.stringify(c,null,2));
 fs.writeFileSync(path.join(tmp,'runtime/one_c_queue.json'),JSON.stringify({siteRequests:[],siteRequestFiles:[],oneCSyncLogs:[],siteRequestCounters:{}},null,2));
}

module.exports={freshFixtureRuntime};
