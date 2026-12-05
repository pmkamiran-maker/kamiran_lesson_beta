'use strict';
// Real HTTP integration in an isolated runtime. No production user, file or enquiry is modified.
const fs=require('fs'),path=require('path'),os=require('os'),http=require('http'),crypto=require('crypto'),assert=require('assert/strict'),cp=require('child_process');
const ROOT=path.resolve(__dirname,'..'),TMP=fs.mkdtempSync(path.join(os.tmpdir(),'kamiran-studio-68-')),rows=[],before={};
for(const rel of ['runtime/cms.json','runtime/one_c_queue.json','src/default-cms.json'])before[rel]=fs.readFileSync(path.join(ROOT,rel));
for(const rel of ['server.js','src'])fs.cpSync(path.join(ROOT,rel),path.join(TMP,rel),{recursive:true});
require('./test-fixture').freshFixtureRuntime(ROOT,TMP);
fs.symlinkSync(path.join(ROOT,'public'),path.join(TMP,'public'),'junction');
process.env.KAMIRAN_SKIP_BOOTSTRAP='1';process.env.ONE_C_INTEGRATION_ENABLED='false';
const site=require(path.join(TMP,'server')),Studio=require(path.join(TMP,'src/studio'));const cms=site.readCms();
const password='QA68-'+crypto.randomBytes(16).toString('hex');
for(const [name,role]of [['owner','superadmin'],['teacher','teacher'],['student','student'],['visitor','user'],['moderator','moderator']]){const h=site.hashPassword(password);cms.users.push({id:'qa68-'+name,firstName:'Test',lastName:name,name:'Test '+name,email:name+'@studio68.test',role,enabled:true,mustChangePassword:false,passwordHash:h.hash,passwordSalt:h.salt,providers:['local'],programmeAccess:[]});}site.writeCms(cms);
const server=http.createServer(site.router),cookies={};let base;
function eq(name,a,b){assert.deepEqual(a,b,name);rows.push({name,pass:true});}function ok(name,x){assert.ok(x,name);rows.push({name,pass:true});}
async function request(url,{user='guest',method='GET',body,status}={}){const headers={};if(cookies[user])headers.Cookie=cookies[user];if(body!==undefined)headers['Content-Type']='application/json';const r=await fetch(base+url,{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'}),bytes=Buffer.from(await r.arrayBuffer());let data;try{data=JSON.parse(bytes.toString());}catch{data=bytes.toString();}if(r.headers.get('set-cookie'))cookies[user]=r.headers.get('set-cookie').split(';')[0];if(status!==undefined)eq(`${method} ${url} (${user})`,r.status,status);return {status:r.status,data,bytes};}
const post=(url,body,user='owner',status=200)=>request(url,{user,method:'POST',body,status});
async function load(){return(await request('/api/admin/cms/draft',{user:'owner',status:200})).data;}
async function publish(doc){return post('/api/admin/cms/publish',{cms:doc.cms,contentRevision:doc.contentRevision,draftRevision:doc.draftRevision});}
server.listen(0,'127.0.0.1',async()=>{base='http://127.0.0.1:'+server.address().port;try{
 for(const name of ['owner','teacher','student','visitor','moderator'])await post('/api/auth/login',{email:name+'@studio68.test',password},name);
 await request('/api/admin/studio/files',{status:401});await request('/api/admin/studio/files',{user:'moderator',status:403});await request('/api/admin/studio/files',{user:'student',status:403});await request('/api/admin/studio/files',{user:'owner',status:200});
 await post('/api/admin/studio/upload',{filename:'bad.html',dataUrl:'data:text/html;base64,PHNjcmlwdD4='},'owner',400);
 await post('/api/admin/studio/upload',{filename:'bad.pdf',dataUrl:'data:application/pdf;base64,dGhpcyBpcyBub3QgYSBwZGY='},'owner',400);
 const bytes=Buffer.from('KAMIRAN studio test document, not for publication.');const file=(await post('/api/admin/studio/upload',{filename:'training-note.txt',dataUrl:'data:text/plain;base64,'+bytes.toString('base64')},'owner',201)).data.file;
 await request(file.url,{status:404});eq('Owner can read unassigned original bytes',(await request(file.url,{user:'owner',status:200})).bytes,bytes);
 // An existing v67 draft must not overwrite the new photo layout when first opened.
 const oldDraft=JSON.parse(JSON.stringify(site.readCms()));delete oldDraft.studioMigration;oldDraft.version='67.0.0';oldDraft.schemaVersion=67;oldDraft._draftRevision=7;
 const oldScope=oldDraft.sections.find(s=>s.id==='tenders_scope');oldScope.title.ru='Existing v67 draft heading';for(const item of oldScope.items)delete item.image;
 fs.writeFileSync(path.join(TMP,'runtime/cms_draft.json'),JSON.stringify(oldDraft));
 const upgraded=await load();eq('Existing draft heading preserved during upgrade',upgraded.cms.sections.find(s=>s.id==='tenders_scope').title.ru,'Existing v67 draft heading');
 eq('Existing draft receives photo assignments',upgraded.cms.sections.find(s=>s.id==='tenders_scope').items.filter(i=>i.image).length,3);eq('Draft revision preserved on upgrade',upgraded.draftRevision,7);
 const d=await load();d.cms.pages.push({id:'studio-qa-page',path:'/studio-qa-page',title:{tm:'QA',ru:'QA',en:'QA'},enabled:true,audience:['guest','authenticated']});
 d.cms.navigation.push({id:'qa68-nav',href:'/studio-qa-page',label:{tm:'QA',ru:'QA',en:'QA'},enabled:true,order:110});
 const section={id:'qa68-section',page:'studio-qa-page',type:'cards',enabled:true,audience:['student','teacher'],order:10,title:{tm:'QA saved',ru:'QA сохранено',en:'QA saved'},subtitle:{},items:[{title:{tm:'one',ru:'один',en:'one'},text:{},image:'/img/external/v64/blueprint.jpg'}],style:{maxWidth:1110,columns:2,imageHeight:250,paddingTop:45,paddingMobile:22},attachments:[{id:file.id,name:file.name,label:{tm:'Faýl',ru:'Документ',en:'Document'}}]};
 d.cms.sections.push(section);const saved=await post('/api/admin/cms/draft',{cms:d.cms,contentRevision:d.contentRevision,draftRevision:d.draftRevision});
 await request(file.url,{user:'student',status:404});ok('Draft is not public',!(await request('/api/cms')).data.sections.some(s=>s.id===section.id));
 await post('/api/admin/cms/draft',{cms:d.cms,contentRevision:d.contentRevision,draftRevision:d.draftRevision},'owner',409);
 d.draftRevision=saved.data.draftRevision;await publish(d);
 eq('Bounded layout saved',site.readCms().sections.find(s=>s.id===section.id).style,section.style);
 await request(file.url,{status:404});await request(file.url,{user:'visitor',status:404});await request(file.url,{user:'student',status:200});await request(file.url,{user:'teacher',status:200});
 let change=await load();change.cms.sections.find(s=>s.id===section.id).audience=['guest'];await publish(change);await request(file.url,{status:200});await request(file.url,{user:'visitor',status:404});
 change=await load();change.cms.sections.find(s=>s.id===section.id).enabled=false;await publish(change);await request(file.url,{status:404});
 ok('Hidden block absent from ordinary admin site',!(await request('/api/cms',{user:'owner'})).data.sections.some(s=>s.id===section.id));
 ok('Hidden block remains in admin preview',(await request('/api/cms?preview=draft',{user:'owner',status:200})).data.sections.some(s=>s.id===section.id));
 change=await load();change.cms.sections.find(s=>s.id===section.id).enabled=true;change.cms.pages.find(p=>p.id==='studio-qa-page').enabled=false;await publish(change);await request(file.url,{status:404});
 const clone=JSON.parse(JSON.stringify(site.readCms())),old=JSON.stringify(clone);ok('Migration only runs once',Studio.migrate(clone)===false);eq('Second migration does not reset contents',JSON.stringify(clone),old);
 const normal=JSON.parse(JSON.stringify(clone));normal.sections.find(s=>s.id===section.id).style={columns:100,background:'url(javascript:alert(1))',paddingTop:-20};Studio.validate(normal);eq('Invalid style bounded/removed',normal.sections.find(s=>s.id===section.id).style,{columns:6,paddingTop:0});
 const afterRestart=JSON.parse(cp.execFileSync(process.execPath,['-e',"const c=require('./server').readCms();console.log(JSON.stringify(c.sections.find(s=>s.id==='qa68-section')))"],{cwd:TMP,encoding:'utf8'}));eq('Section and attachment persist across a fresh Node process',afterRestart.attachments[0].id,file.id);eq('Sizes persist across restart',afterRestart.style.maxWidth,1110);
 const tender=site.readCms().sections.find(s=>s.id==='tenders_scope');eq('Three tender photo cards',tender.items.filter(i=>i.image).length,3);eq('Tender card photos are distinct',new Set(tender.items.map(i=>i.image)).size,3);
 for(const item of tender.items)ok('Tender photo exists '+item.image,fs.existsSync(path.join(ROOT,'public',item.image)));
 for(const [file,bytes]of Object.entries(before))eq('Installed source unchanged: '+file,fs.readFileSync(path.join(ROOT,file)),bytes);
 console.log('Studio v68 integration PASS: '+rows.length+' assertions. Real HTTP, temporary runtime.');
 if(process.env.TEST_REPORT_PATH)fs.writeFileSync(process.env.TEST_REPORT_PATH,JSON.stringify({pass:true,checks:rows},null,2));
}catch(error){console.error(error.stack);process.exitCode=1;}finally{server.close();fs.rmSync(TMP,{recursive:true,force:true});}});
