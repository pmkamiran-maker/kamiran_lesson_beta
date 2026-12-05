'use strict';
/* End-to-end HTTP tests use a temporary runtime. No live account or enquiry is changed. */
const fs=require('fs'),path=require('path'),os=require('os'),http=require('http'),crypto=require('crypto'),assert=require('assert/strict'),cp=require('child_process');
const ROOT=path.resolve(__dirname,'..'),TMP=fs.mkdtempSync(path.join(os.tmpdir(),'kamiran-v67-'));
for(const rel of ['server.js','src/access-control.js','src/enterprise.js','src/editor.js','src/editor-defaults.json','src/enterprise-api.js','src/studio.js','src/studio-api.js','src/default-cms.json','src/owner-bootstrap.json','runtime/cms.json','runtime/one_c_queue.json']){fs.mkdirSync(path.dirname(path.join(TMP,rel)),{recursive:true});fs.copyFileSync(path.join(ROOT,rel),path.join(TMP,rel));}
fs.symlinkSync(path.join(ROOT,'public'),path.join(TMP,'public'),'junction');
const original=Object.fromEntries(['runtime/cms.json','runtime/one_c_queue.json'].map(r=>[r,fs.readFileSync(path.join(ROOT,r))]));
process.env.ONE_C_INTEGRATION_ENABLED='false';process.env.KAMIRAN_SKIP_BOOTSTRAP='1';
require('./test-fixture').freshFixtureRuntime(ROOT,TMP);
const site=require(path.join(TMP,'server')),E=require(path.join(TMP,'src/enterprise')),rows=[];
function eq(name,a,b){assert.deepEqual(a,b,name);rows.push({name,pass:true});}function ok(name,v){assert.ok(v,name);rows.push({name,pass:true});}
const password='Test67-'+crypto.randomBytes(16).toString('hex');
const cms=site.readCms();for(const [id,role]of [['owner','superadmin'],['learner','student'],['teacher','teacher'],['visitor','user'],['manager','manager']]){const h=site.hashPassword(password);cms.users.push({id:'test67-'+id,role,firstName:'Test',lastName:id,name:'Test '+id,email:id+'@test67.example',passwordHash:h.hash,passwordSalt:h.salt,enabled:true,programmeAccess:[],providers:['local'],provider:'local',mustChangePassword:false});}site.writeCms(cms);
const queueOriginal=fs.readFileSync(path.join(TMP,'runtime/one_c_queue.json'));const server=http.createServer(site.router);let base;
const jars={};
async function call(url,{user='guest',method='GET',body,expect}={}){const headers={};if(jars[user])headers.Cookie=jars[user];if(body!==undefined)headers['Content-Type']='application/json';const r=await fetch(base+url,{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'});const bytes=Buffer.from(await r.arrayBuffer());let data;try{data=JSON.parse(bytes.toString())}catch{data=bytes.toString()};const cookie=r.headers.get('set-cookie');if(cookie)jars[user]=cookie.split(';')[0];if(expect!==undefined)eq(method+' '+url+' as '+user,r.status,expect);return {status:r.status,data,bytes,headers:r.headers};}
const post=(url,body,user='owner',expect=200)=>call(url,{method:'POST',body,user,expect});
async function savePublish(c,revision){const d=await call('/api/admin/cms/draft',{user:'owner',expect:200});await post('/api/admin/cms/publish',{cms:c,contentRevision:revision??d.data.contentRevision,draftRevision:d.data.draftRevision});}
server.listen(0,'127.0.0.1',async()=>{base='http://127.0.0.1:'+server.address().port;try{
 for(const u of ['owner','learner','teacher','visitor','manager'])await post('/api/auth/login',{email:u+'@test67.example',password},u);
 const guest=(await call('/api/cms',{expect:200})).data;eq('Guest has no materials',guest.materials.length,0);eq('Guest has no tests',guest.tests.length,0);ok('Guest navigation excludes materials and tests',!guest.navigation.some(n=>['/materials','/tests'].includes(n.href)));ok('Operational records not public',!guest.businessRequests&&guest.certificates.length===0);
 await call('/materials',{expect:302});await call('/api/materials',{expect:401});await call('/api/materials',{user:'visitor',expect:403});await call('/api/materials',{user:'learner',expect:403});
 const material=cid=>site.readCms().materials.find(m=>(m.courseId===cid||m.courseIds?.includes(cid))&&m.fileUrl),c02=material('c02'),c15=material('c15');ok('Protected c02 and c15 test fixtures exist',c02&&c15);
 await call(c02.fileUrl,{expect:401});await call(c02.fileUrl,{user:'visitor',expect:403});
 const grant=(id,courseId,status='approved')=>post('/api/admin/programme-access/save',{userId:'test67-'+id,courseId,status});
 await post('/api/admin/programme-access/save',{userId:'test67-visitor',courseId:'c02',status:'approved'},'visitor',403);
 await grant('learner','c02');let personal=(await call('/api/cms',{user:'learner',expect:200})).data;ok('Student sees only approved c02 materials',personal.materials.length>0&&personal.materials.every(m=>E.coursesFor(m).includes('c02')));eq('Student tests still private',personal.tests.length,0);
 const opened=await call(c02.fileUrl,{user:'learner',expect:200});ok('Downloaded c02 matches physical bytes',opened.bytes.equals(fs.readFileSync(path.join(ROOT,'public',c02.fileUrl))));ok('Protected material response is not public-cached',opened.headers.get('cache-control').includes('private'));
 await call(c15.fileUrl,{user:'learner',expect:403});await grant('learner','c15','pending');await call(c15.fileUrl,{user:'learner',expect:403});await grant('learner','c15');await call(c15.fileUrl,{user:'learner',expect:200});
 await grant('teacher','c02');personal=(await call('/api/cms',{user:'teacher'})).data;ok('Teacher material assignment is respected',personal.materials.length>0&&personal.materials.every(m=>E.coursesFor(m).includes('c02')));await call(c15.fileUrl,{user:'teacher',expect:403});
 eq('Owner sees all material records',(await call('/api/materials',{user:'owner',expect:200})).data.materials.length,240);eq('Owner sees all private tests',(await call('/api/tests',{user:'owner',expect:200})).data.tests.length,122);
 await grant('learner','c02','revoked');await call(c02.fileUrl,{user:'learner',expect:403});await grant('learner','c02');
 const req=await post('/api/contact',{name:'Test learner',email:'learner@test67.example',phone:'+99362000000',courseId:'c03',message:'Test application'},'learner',201);ok('Training request saved',req.data.ok);await call(material('c03').fileUrl,{user:'learner',expect:403});
 const beforeBusiness=fs.readFileSync(path.join(TMP,'runtime/one_c_queue.json'));
 for(const department of ['tenders','construction'])await post('/api/business-requests',{department,name:'Test Enquirer',email:'enquiry@test67.example',company:'QA',message:'Separate department enquiry'},'guest',201);
 eq('Business enquiries do not change 1C queue',fs.readFileSync(path.join(TMP,'runtime/one_c_queue.json')),beforeBusiness);
 for(const department of ['tenders','construction']){const r=await call('/api/admin/business-requests?department='+department,{user:'manager',expect:200});eq('Department isolation '+department,r.data.requests.length,1);eq('Correct department '+department,r.data.requests[0].department,department);}
 await call('/api/admin/business-requests',{user:'learner',expect:403});
 // v70 default-off is tested in editor-test; explicitly enable public registry for this opt-in scenario.
 let registry=site.readCms();registry.pages.find(p=>p.id==='certificates').enabled=true;site.writeCms(registry);
 // Scans: stored outside public/, unpublished bytes inaccessible, public lookup is opt-in.
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
 const upload=await post('/api/admin/certificates/upload',{dataUrl:png},'owner',201),scan=upload.data.scanFile;
 await call('/api/certificates/assets/'+scan,{expect:404});
 const cert=await post('/api/admin/certificates/save',{firstName:'Murat',lastName:'Ataev',holderName:'Murat Ataev',number:'QA-670001',courseId:'c02',issueDate:'2026-10-01',scanFile:scan,published:true,publicConsent:true,enabled:true});
 let search=await call('/api/certificates/search?q=Murat%20Ataev',{expect:200});eq('Full-name certificate search finds one record',search.data.certificates.length,1);eq('Search returns uploaded scan',search.data.certificates[0].scanUrl,'/api/certificates/assets/'+scan);await call('/api/certificates/assets/'+scan,{expect:200});
 // Content draft does not overwrite operational data; conflicts protect both draft and live revisions.
 let load=(await call('/api/admin/cms/draft',{user:'owner'})).data;const doc=load.cms;doc.sections.find(s=>s.id==='home_advantages').title.ru='QA persisted heading';
 doc.pages.push({id:'qa-page',path:'/qa-page',title:{tm:'QA',ru:'QA',en:'QA'},enabled:true,audience:['student','teacher','user']});doc.navigation.push({id:'qa-link',href:'/qa-page',label:{tm:'QA',ru:'QA',en:'QA'},enabled:true,order:100});doc.sections.push({id:'qa-block',page:'qa-page',type:'cards',order:10,enabled:true,audience:['student','teacher','user'],title:{tm:'QA page title',ru:'QA page title',en:'QA page title'},items:[]});
 let saved=await post('/api/admin/cms/draft',{cms:doc,contentRevision:load.contentRevision,draftRevision:load.draftRevision});await post('/api/admin/cms/draft',{cms:doc,contentRevision:load.contentRevision,draftRevision:load.draftRevision},'owner',409);
 await grant('learner','c15','revoked');
 await post('/api/admin/cms/publish',{cms:doc,contentRevision:load.contentRevision,draftRevision:saved.data.draftRevision});
 eq('Publishing draft preserves latest enrolment decision',site.readCms().users.find(u=>u.id==='test67-learner').programmeAccess.find(a=>a.courseId==='c15').status,'revoked');eq('Certificate records survive content publication',site.readCms().certificates.length,1);eq('Business records survive publication',site.readCms().businessRequests.length,2);
 await post('/api/admin/cms/publish',{cms:doc,contentRevision:load.contentRevision,draftRevision:0},'owner',409);
 await call('/qa-page',{expect:404});await call('/qa-page',{user:'visitor',expect:200});await call('/qa-page',{user:'learner',expect:200});await call('/qa-page',{user:'manager',expect:404});
 ok('Hidden audience absent from guest CMS',!(await call('/api/cms')).data.pages.some(p=>p.path==='/qa-page'));
 let live=(await call('/api/admin/export',{user:'owner'})).data;live.pages.find(p=>p.id==='qa-page').enabled=false;live.sections.find(s=>s.id==='home_advantages').enabled=false;await savePublish(live);
 await call('/qa-page',{user:'owner',expect:404});ok('Disabled section absent on normal owner site',!(await call('/api/cms',{user:'owner'})).data.sections.some(s=>s.id==='home_advantages'));ok('Disabled section remains in admin',(await call('/api/admin/export',{user:'owner'})).data.sections.some(s=>s.id==='home_advantages'));
 const diskCms=JSON.parse(fs.readFileSync(path.join(TMP,'runtime/cms.json')));eq('Published value on disk',diskCms.sections.find(s=>s.id==='home_advantages').title.ru,'QA persisted heading');const restart=cp.execFileSync(process.execPath,['-e',"const x=require('./server').readCms();console.log(x.sections.find(s=>s.id==='home_advantages').title.ru)"],{cwd:TMP,encoding:'utf8'}).trim();eq('Fresh Node process keeps published value',restart,'QA persisted heading');
 const c=site.readCms().certificates[0];await post('/api/admin/certificates/save',{...c,published:false});eq('Unpublishing removes scan immediately',(await call('/api/certificates/assets/'+scan)).status,404);eq('Unpublishing removes full-name result',(await call('/api/certificates/search?q=Murat%20Ataev')).data.found,false);
 for(const rel of Object.keys(original))eq('Installed data untouched '+rel,fs.readFileSync(path.join(ROOT,rel)),original[rel]);
 console.log('Enterprise/CMS/materials integration PASS: '+rows.length+' assertions. Temporary runtime only.');
 if(process.env.TEST_REPORT_PATH)fs.writeFileSync(process.env.TEST_REPORT_PATH,JSON.stringify({pass:true,checks:rows},null,2));
}catch(error){console.error('Enterprise integration FAILED:',error.stack);process.exitCode=1;}finally{server.close();fs.rmSync(TMP,{recursive:true,force:true});}});
