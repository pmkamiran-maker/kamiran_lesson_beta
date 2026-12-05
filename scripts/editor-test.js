'use strict';
// New v70 scenarios use native HTTP and a temporary content root, never the installed runtime.
const fs=require('fs'),path=require('path'),os=require('os'),http=require('http'),crypto=require('crypto'),assert=require('assert/strict'),cp=require('child_process');
const ROOT=path.resolve(__dirname,'..'),TMP=fs.mkdtempSync(path.join(os.tmpdir(),'kamiran-editor70-')),rows=[];
for(const rel of ['server.js','src'])fs.cpSync(path.join(ROOT,rel),path.join(TMP,rel),{recursive:true});
require('./test-fixture').freshFixtureRuntime(ROOT,TMP);fs.symlinkSync(path.join(ROOT,'public'),path.join(TMP,'public'),'junction');
process.env.KAMIRAN_SKIP_BOOTSTRAP='1';process.env.ONE_C_INTEGRATION_ENABLED='false';
const site=require(path.join(TMP,'server')),Editor=require(path.join(TMP,'src/editor')),Layout=require(path.join(TMP,'public/js/cms-layout'));
const original=Object.fromEntries(['runtime/cms.json','runtime/one_c_queue.json','src/default-cms.json'].map(k=>[k,fs.readFileSync(path.join(ROOT,k))]));
const password='Test70-'+crypto.randomBytes(20).toString('hex');let cms=site.readCms();
for(const role of ['superadmin','student','teacher','user','moderator']){const h=site.hashPassword(password);cms.users.push({id:'editor70-'+role,email:role+'@editor70.test',name:'Test '+role,firstName:'Test',lastName:role,role,enabled:true,mustChangePassword:false,passwordHash:h.hash,passwordSalt:h.salt,providers:['local'],programmeAccess:[]});}site.writeCms(cms);
function eq(name,a,b){assert.deepEqual(a,b,name);rows.push({name,pass:true});}function ok(name,a){assert.ok(a,name);rows.push({name,pass:true});}
const server=http.createServer(site.router);let base;const cookies={};
async function call(url,{user='guest',method='GET',body,raw,headers={},expect}={}){if(cookies[user])headers.Cookie=cookies[user];if(body!==undefined)headers['Content-Type']='application/json';const r=await fetch(base+url,{method,headers,body:raw??(body!==undefined?JSON.stringify(body):undefined),redirect:'manual'});const bytes=Buffer.from(await r.arrayBuffer());let data;try{data=JSON.parse(bytes.toString())}catch{data=bytes.toString()};if(r.headers.get('set-cookie'))cookies[user]=r.headers.get('set-cookie').split(';')[0];if(expect!==undefined)eq(method+' '+url+' as '+user,r.status,expect);return{data,bytes,status:r.status,headers:r.headers};}
const post=(url,body,user='superadmin',expect=200)=>call(url,{body,user,method:'POST',expect});
const load=async()=> (await call('/api/admin/cms/draft',{user:'superadmin',expect:200})).data;
const publish=async d=>post('/api/admin/cms/publish',{cms:d.cms,contentRevision:d.contentRevision,draftRevision:d.draftRevision});
server.listen(0,'127.0.0.1',async()=>{base='http://127.0.0.1:'+server.address().port;try{
 for(const role of ['superadmin','student','teacher','user','moderator'])await post('/api/auth/login',{email:role+'@editor70.test',password},role);
 for(const role of ['guest','superadmin','student','teacher','user']){
  await call('/certificates',{user:role,expect:404});await call('/api/certificates/search?q=Test%20Name',{user:role,expect:404});
  const publicCms=(await call('/api/cms',{user:role,expect:200})).data;
  ok('No public certificate menu '+role,!publicCms.navigation.some(n=>n.href==='/certificates'));
  ok('No public certificate sections '+role,!publicCms.sections.some(s=>s.page==='certificates'||s.type==='certificate'));
 }
 ok('Certificate page preserved in administrator content',(await load()).cms.pages.some(p=>p.id==='certificates'&&p.enabled===false));
 ok('Sitemap excludes certificates',!(await call('/sitemap.xml')).data.includes('/certificates'));
 // Migration changes only once, preserves edited content and existing array records.
 let legacy=JSON.parse(JSON.stringify(cms));delete legacy.editorMigration;legacy.pages.find(p=>p.id==='certificates').enabled=true;
 legacy.sections.find(s=>s.id==='tenders_scope').title.ru='Keep this edited heading';const oldCourses=JSON.stringify(legacy.courses),oldTests=JSON.stringify(legacy.tests),oldUsers=JSON.stringify(legacy.users);
 ok('Upgrade migration runs',Editor.migrate(legacy));eq('Existing edited text preserved',legacy.sections.find(s=>s.id==='tenders_scope').title.ru,'Keep this edited heading');eq('Course arrays preserved',JSON.stringify(legacy.courses),oldCourses);eq('Test questions preserved',JSON.stringify(legacy.tests),oldTests);eq('Accounts preserved',JSON.stringify(legacy.users),oldUsers);
 legacy.pages.find(p=>p.id==='certificates').enabled=true;ok('Migration is not reapplied',!Editor.migrate(legacy));eq('Intentional admin re-enable is not reset',legacy.pages.find(p=>p.id==='certificates').enabled,true);
 const image=fs.readFileSync(path.join(ROOT,'public/img/external/v64/blueprint.jpg'));
 const doc=(await post('/api/admin/studio/upload',{filename:'QA70.txt',dataUrl:'data:text/plain;base64,'+Buffer.from('Editor70 actual file').toString('base64')},'superadmin',201)).data.file;
 const videoBytes=fs.readFileSync(path.join(ROOT,'scripts/fixtures/editor-video.webm'));
 const video=(await call('/api/admin/studio/video',{user:'superadmin',method:'POST',raw:videoBytes,headers:{'X-Filename':'QA70.webm','Content-Type':'video/webm'},expect:201})).data.file;
 eq('Video bytes preserved',video.size,videoBytes.length);eq('Video SHA matches original',video.sha256,crypto.createHash('sha256').update(videoBytes).digest('hex'));
 await call(video.url+'?inline=1',{expect:404});await call(doc.url,{expect:404});
 await call('/api/admin/studio/video',{user:'student',method:'POST',raw:videoBytes,headers:{'X-Filename':'video.webm'},expect:403});
 await call('/api/admin/studio/video',{user:'superadmin',method:'POST',raw:Buffer.from('<script>not a video</script>'),headers:{'X-Filename':'video.mp4'},expect:400});
 await call('/api/admin/studio/video',{user:'superadmin',method:'POST',raw:videoBytes,headers:{'X-Filename':'video.html'},expect:400});
 const pages=['home','catalog','company','enterprise','tenders','construction','news','contacts'];
 let d=await load();for(const page of pages){
   const first=d.cms.sections.find(s=>s.page===page&&s.type!=='hero');first.title.ru='QA70 editable '+page;first.style={fontFamily:'georgia',headingSize:38,bodySize:17,maxWidth:1180,imageHeight:244,headingWeight:600,lineHeight:1.65};
   d.cms.pages.find(p=>p.id===page).copy.details={tm:'TM details',ru:'QA70 Подробнее '+page,en:'EN details'};
   d.cms.sections.push({id:'qa70-'+page,page,type:'cards',order:999,enabled:true,audience:['guest','authenticated'],title:{tm:'TM '+page,ru:'QA70 '+page,en:'EN '+page},items:[{title:{tm:'TM',ru:'Card 70',en:'EN'},text:{tm:'TM text',ru:'Paragraph 70',en:'EN text'},image:'/img/external/v64/blueprint.jpg'}],attachments:[{id:doc.id,label:{tm:'Faýl',ru:'Файл',en:'File'}}],videos:[{id:video.id,name:video.name,title:{tm:'Wideo',ru:'Видео',en:'Video'}}],style:{fontFamily:'verdana',headingSize:32,columns:2,videoWidth:640}});
 }
 const contact=d.cms.sections.find(s=>s.id==='body_contacts_1');contact.data.contacts.phones=['+993 QA70'];
 const saved=await post('/api/admin/cms/draft',{cms:d.cms,contentRevision:d.contentRevision,draftRevision:d.draftRevision});
 await call(doc.url,{expect:404});await call(video.url+'?inline=1',{expect:404});
 await post('/api/admin/cms/draft',{cms:d.cms,contentRevision:d.contentRevision,draftRevision:d.draftRevision},'superadmin',409);
 d.draftRevision=saved.data.draftRevision;await publish(d);
 for(const page of pages){const current=site.readCms().sections.find(s=>s.id==='qa70-'+page);eq('Page section persists '+page,current.title.ru,'QA70 '+page);eq('Font family retained '+page,current.style.fontFamily,'verdana');eq('Video retained '+page,current.videos[0].id,video.id);eq('File retained '+page,current.attachments[0].id,doc.id);}
 eq('Contact data is edited at actual source',site.readCms().sections.find(s=>s.id==='body_contacts_1').data.contacts.phones,['+993 QA70']);
 const inline=await call(video.url+'?inline=1',{expect:200});eq('Inline video MIME',inline.headers.get('content-type'),'video/webm');eq('Full video playback bytes',inline.bytes,videoBytes);
 const partial=await call(video.url+'?inline=1',{headers:{Range:'bytes=10-35'},expect:206});eq('Video seek Content-Range',partial.headers.get('content-range'),'bytes 10-35/'+videoBytes.length);eq('Video seek bytes',partial.bytes,videoBytes.subarray(10,36));
 await call(video.url+'?inline=1',{headers:{Range:'bytes=999999-1000000'},expect:416});await call(video.url+'?inline=1',{method:'HEAD',expect:200});await call(doc.url,{expect:200});
 d=await load();for(const s of d.cms.sections)if(s.id.startsWith('qa70-'))s.enabled=false;await publish(d);await call(video.url+'?inline=1',{expect:404});await call(doc.url,{expect:404});
 const persisted=JSON.parse(cp.execFileSync(process.execPath,['-e',"const c=require('./server').readCms();console.log(JSON.stringify(c))"],{cwd:TMP,encoding:'utf8',maxBuffer:20*1024*1024}));
 for(const page of pages){eq('Sections remain after new Node process '+page,persisted.sections.find(s=>s.id==='qa70-'+page).title.ru,'QA70 '+page);eq('Page-local labels survive restart '+page,persisted.pages.find(p=>p.id===page).copy.details.ru,'QA70 Подробнее '+page);}
 eq('Certificate page remains off after publish and restart',persisted.pages.find(p=>p.id==='certificates').enabled,false);
 eq('Fonts constrained to known safe names',Layout.normalize({fontFamily:'url(evil)',headingWeight:9999,lineHeight:99}),{headingWeight:900,lineHeight:2.5});
 for(const key of ['body_company','body_company_1','body_company_2','body_company_3','body_contacts'])ok('Descriptive block is editable, not hard-coded '+key,persisted.sections.find(s=>s.id===key).type!=='builtin');
 for(const [key,bytes]of Object.entries(original))eq('Original installed data unchanged '+key,fs.readFileSync(path.join(ROOT,key)),bytes);
 console.log('v70 complete-editor integration PASS: '+rows.length+' assertions. Native HTTP and restart, temporary runtime.');
 if(process.env.TEST_REPORT_PATH)fs.writeFileSync(process.env.TEST_REPORT_PATH,JSON.stringify({pass:true,checks:rows},null,2));
}catch(error){console.error(error.stack);process.exitCode=1;}finally{server.closeAllConnections();server.close();fs.rmSync(TMP,{recursive:true,force:true});}});
