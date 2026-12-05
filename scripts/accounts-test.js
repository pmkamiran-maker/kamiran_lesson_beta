'use strict';
/* Offline integration tests. All writes occur in a temporary site, not the installed runtime. */
const fs=require('fs'),path=require('path'),os=require('os'),http=require('http'),assert=require('assert/strict'),crypto=require('crypto');
const ROOT=path.resolve(__dirname,'..'),TMP=fs.mkdtempSync(path.join(os.tmpdir(),'kamiran-v66-test-'));
const rows=[];let server,oneCServer;const savedEnv={...process.env};
function copy(rel){const target=path.join(TMP,rel);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(ROOT,rel),target);}
for(const rel of ['server.js','src/enterprise.js','src/editor.js','src/editor-defaults.json','public/js/editor-schema.js','src/enterprise-api.js','src/studio.js','src/studio-api.js','public/js/cms-layout.js','src/access-control.js','src/default-cms.json','src/owner-bootstrap.json','runtime/cms.json','runtime/one_c_queue.json'])copy(rel);
require('./test-fixture').freshFixtureRuntime(ROOT,TMP);
const initial='Initial-'+crypto.randomBytes(12).toString('hex'),nextPass='Changed-'+crypto.randomBytes(12).toString('hex'),oneCToken=crypto.randomBytes(24).toString('hex');
const seed=JSON.parse(fs.readFileSync(path.join(TMP,'src/owner-bootstrap.json')));
seed.email='owner-'+crypto.randomBytes(4).toString('hex')+'@example.test';seed.passwordSalt=crypto.randomBytes(16).toString('hex');seed.passwordHash=crypto.scryptSync(initial,seed.passwordSalt,64).toString('hex');
fs.writeFileSync(path.join(TMP,'src/owner-bootstrap.json'),JSON.stringify(seed));
Object.assign(process.env,{DEV_SHOW_RESET_LINK:'true',DEV_DEMO_GOOGLE_ENABLED:'true',ONE_C_INTEGRATION_ENABLED:'false',ONE_C_API_TOKEN:oneCToken,GOOGLE_CLIENT_ID:'test-client.apps.googleusercontent.com',GOOGLE_CLIENT_SECRET:'test-no-network',PUBLIC_BASE_URL:'http://localhost:3000',ADMIN_PASSWORD:'RetiredSharedPassword!'});delete process.env.KAMIRAN_SKIP_BOOTSTRAP;
const site=require(path.join(TMP,'server.js')),Access=require(path.join(TMP,'src/access-control.js'));
function check(name,fn){fn();rows.push({name,pass:true});}
function eq(name,a,b){check(name,()=>assert.deepEqual(a,b));}
function ok(name,v){check(name,()=>assert.ok(v,name));}
function hashes(){return Object.fromEntries(['runtime/cms.json','runtime/one_c_queue.json','src/default-cms.json'].map(r=>[r,crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT,r))).digest('hex')]));}
const originalHashes=hashes();
const before=site.readCms();const beforeIds=before.users.map(u=>u.id),queueOriginal=fs.readFileSync(path.join(TMP,'runtime/one_c_queue.json'));
site.initializeAccounts();site.initializeAccounts();
let fresh=site.readCms();
eq('One-time owner initialization creates exactly one account',fresh.users.length,before.users.length+1);
ok('Existing account IDs retained',beforeIds.every(id=>fresh.users.some(u=>u.id===id)));
eq('Bootstrap has not touched 1C bytes',fs.readFileSync(path.join(TMP,'runtime/one_c_queue.json')),queueOriginal);
ok('Backup created before owner initialization',fs.readdirSync(path.join(TMP,'runtime/backups')).some(n=>n.startsWith('cms-before-v66')));
const ownerId=fresh.authBootstrap.userId;
ok('Only a salted hash is stored for owner',!JSON.stringify(fresh).includes(initial)&&fresh.users.find(u=>u.id===ownerId).passwordHash);
const jars={guest:{},owner:{},learner:{},teacher:{},moderator:{},manager:{},admin:{}};
let base;
async function request(url,{method='GET',body,jar=jars.guest,headers={},status,serverBase=base}={}){
 const h={...headers};if(body!==undefined){h['Content-Type']=h['Content-Type']||'application/json';body=typeof body==='string'?body:JSON.stringify(body);}
 const cookies=Object.entries(jar).map(([k,v])=>k+'='+v).join('; ');if(cookies)h.Cookie=cookies;
 const r=await fetch(serverBase+url,{method,body,headers:h,redirect:'manual'});const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=text;}
 for(const cookie of (typeof r.headers.getSetCookie==='function'?r.headers.getSetCookie():(r.headers.get('set-cookie')||'').split(/,(?=\s*[^;,=]+=)/).filter(Boolean))){const [kv]=cookie.split(';'),i=kv.indexOf('=');jar[kv.slice(0,i)]=kv.slice(i+1);}
 if(status!==undefined)assert.equal(r.status,status,`${method} ${url}: ${r.status} ${text.slice(0,260)}`);
 return {data,status:r.status,headers:r.headers,text};
}
const post=(url,body,jar=jars.guest,status=200,headers={})=>request(url,{method:'POST',body,jar,status,headers});
async function makeUser(label){const jar=jars[label]||{};const payload={firstName:'Имя',lastName:label,email:label+'@example.test',password:'Test66-'+label+'-secret'};const out=await post('/api/auth/register',{...payload,role:'superadmin',enabled:true},jar,201);return {...payload,id:out.data.user.id,jar};}
async function assign(user,role,actor=jars.owner,enabled=true){return post('/api/admin/users/save',{id:user.id,firstName:user.firstName,lastName:user.lastName,role,enabled},actor);}
async function roleBlocked(jar,status){for(const u of ['/api/tests','/api/tests/'+before.tests[0].id])eq(u+' denies unauthorised', (await request(u,{jar})).status,status);eq('Submit endpoint denies unauthorised',(await post('/api/test/submit',{testId:before.tests[0].id,answers:[0]},jar,status)).status,status);}
(async()=>{
 server=http.createServer(site.router);await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
 const publicCms=(await request('/api/cms')).data;
 eq('Guests receive no test bank',publicCms.tests,[]);eq('Guests receive no other users',publicCms.users,[]);
 eq('Public course count',publicCms.courses.length,18);eq('Public material count (private)',publicCms.materials.length,0);eq('Private materials retained',site.readCms().materials.length,240);eq('Private test count',site.readCms().tests.length,122);
 ok('Public navigation contains no tests',!publicCms.navigation.some(n=>String(n.href).startsWith('/tests')));
 const text=JSON.stringify(publicCms);ok('Public CMS has no test route links',!/["'](?:href|url|link)["']:\s*["']\/tests(?:\/|["'])/.test(text));
 ok('Public CMS contains no password or reset material',!text.includes('passwordHash')&&!text.includes('passwordSalt')&&!text.includes('passwordResetTokenHash'));
 for(const u of ['/tests','/tests/'+before.tests[0].id,'/admin'])eq('Guest route redirects to shared login '+u,(await request(u,{status:302})).headers.get('location').startsWith('/login'),true);
 await roleBlocked(jars.guest,401);
 eq('Sitemap hides private tests',(await request('/sitemap.xml')).text.includes('/tests'),false);
 for(const u of ['/src/default-cms.json','/src/owner-bootstrap.json','/runtime/cms.json','/docs/FINAL_VERIFY_V65.txt','/.env'])eq('Private file unavailable '+u,(await request(u)).status,404);
 eq('Malformed cookies do not crash public route',(await request('/api/auth/status',{headers:{Cookie:'bad=%GG'}})).status,200);
 eq('Password-only admin login retired',(await post('/api/admin/login',{password:process.env.ADMIN_PASSWORD},{},410)).status,410);
 eq('Demo Google is disabled regardless of old ENV',(await post('/api/auth/demo-google',{}, {},404)).status,404);
 const pre=await post('/api/auth/login',{email:seed.email,password:initial},jars.owner);
 eq('Owner uses same email login',pre.data.user.role,'superadmin');eq('Initial owner must change password',pre.data.redirectTo,'/dashboard?setup=1');
 eq('Initial owner cannot use CMS before setup',(await request('/api/admin/export',{jar:jars.owner})).status,403);
 ok('Session is HttpOnly',pre.headers.get('set-cookie').includes('HttpOnly'));ok('Session is SameSite Lax',pre.headers.get('set-cookie').includes('SameSite=Lax'));ok('Session has expiry',pre.headers.get('set-cookie').includes('Max-Age=28800'));
 const setup=await post('/api/auth/change-password',{currentPassword:initial,password:nextPass},jars.owner);
 eq('Password change enters CMS',setup.data.redirectTo,'/admin');eq('Setup flag cleared',setup.data.user.mustChangePassword,false);
 eq('Owner CMS page is reachable',(await request('/admin',{jar:jars.owner})).status,200);
 const ownerStatus=(await request('/api/admin/check',{jar:jars.owner})).data;ok('Owner sees account management',ownerStatus.tabs.includes('users'));
 const safeExport=await request('/api/admin/export',{jar:jars.owner});ok('CMS UI never receives password hashes',!safeExport.text.includes('passwordHash')&&!safeExport.text.includes('passwordSalt'));
 const seedHash=site.readCms().users.find(u=>u.id===ownerId).passwordHash;site.initializeAccounts();eq('Restart initialization does not reset owner password',site.readCms().users.find(u=>u.id===ownerId).passwordHash,seedHash);
 const valid={firstName:'Мурад',lastName:'Атаев',email:'required@example.test',password:'TestOnly66-Required'};
 for(const field of ['firstName','lastName','email','password']){const p={...valid};delete p[field];eq('Registration requires '+field,(await post('/api/auth/register',p,{},400)).status,400);}
 eq('Invalid email rejected',(await post('/api/auth/register',{...valid,email:'bad'}, {},400)).data.code,'EMAIL_INVALID');
 eq('Name HTML rejected',(await post('/api/auth/register',{...valid,firstName:'<script>'},{},400)).data.code,'NAME_INVALID');
 eq('Short password rejected',(await post('/api/auth/register',{...valid,password:'x'}, {},400)).data.code,'PASSWORD_INVALID');
 const learner=await makeUser('learner'),teacher=await makeUser('teacher'),moderator=await makeUser('moderator'),manager=await makeUser('manager'),admin=await makeUser('admin');
 const status=(await request('/api/auth/status',{jar:learner.jar})).data;
 eq('Registration cannot self-grant admin',status.user.role,'user');eq('Full name stored',status.user.name,'Имя learner');eq('First name stored',status.user.firstName,'Имя');eq('Surname stored',status.user.lastName,'learner');
 eq('Email is case-insensitively unique',(await post('/api/auth/register',{...learner,email:' LEARNER@EXAMPLE.TEST '},{},409)).data.code,'EMAIL_EXISTS');
 await roleBlocked(learner.jar,403);eq('Student has no test results',(await request('/api/cms',{jar:learner.jar})).data.testResults,[]);
 eq('Student cannot open CMS',(await request('/admin',{jar:learner.jar})).status,403);
 eq('Student cannot change permissions',(await post('/api/admin/users/save',{id:learner.id,role:'admin'},learner.jar,403)).status,403);
 const forged=await post('/api/auth/profile',{firstName:'Анна',lastName:'Иванова',role:'admin',email:learner.email},learner.jar);
 eq('Profile cannot change role',forged.data.user.role,'user');eq('Profile immediately updates display name',forged.data.user.name,'Анна Иванова');
 eq('Changing email needs current password',(await post('/api/auth/profile',{firstName:'Анна',lastName:'Иванова',email:'changed@example.test'},learner.jar,400)).data.code,'CURRENT_PASSWORD_INVALID');
 eq('Cross-origin writes denied',(await post('/api/auth/profile',{firstName:'Анна',lastName:'Иванова'},learner.jar,403,{Origin:'https://untrusted.example'})).status,403);
 eq('Form-encoded writes denied',(await request('/api/auth/login',{method:'POST',body:'email=x',headers:{'Content-Type':'application/x-www-form-urlencoded'}})).status,415);
 await assign(teacher,'teacher');await assign(moderator,'moderator');await assign(manager,'manager');await assign(admin,'admin');
 for(const [label,u] of [['teacher',teacher],['moderator',moderator],['admin',admin]]){
  const cms=(await request('/api/cms',{jar:u.jar})).data;ok(label+' gets tests without relogging',cms.tests.length>0);
  ok(label+' sees tests in menu',cms.navigation.some(n=>n.href==='/tests'));
  ok(label+' public test API omits correct answers',cms.tests.every(t=>(t.questions||[]).every(q=>!Object.hasOwn(q,'correct'))));
  eq(label+' can load protected tests page',(await request('/tests',{jar:u.jar})).status,200);
 }
 eq('Teacher cannot get CMS export',(await request('/api/admin/export',{jar:teacher.jar})).status,403);
 eq('Teacher cannot grant roles',(await post('/api/admin/users/save',{id:learner.id,role:'teacher'},teacher.jar,403)).status,403);
 await roleBlocked(manager.jar,403);
 const managerExport=(await request('/api/admin/export',{jar:manager.jar})).data;ok('Manager gets requests, not accounts or tests',managerExport.siteRequests&&!managerExport.users&&!managerExport.tests);
 const moderatorExport=(await request('/api/admin/export',{jar:moderator.jar})).data;ok('Moderator gets content but not user data or settings',moderatorExport.tests&&!moderatorExport.users&&!moderatorExport.settings);
 eq('Moderator cannot alter roles',(await post('/api/admin/users/save',{id:learner.id,role:'teacher'},moderator.jar,403)).status,403);
 eq('Moderator cannot alter site settings endpoint',(await post('/api/admin/site/save',{settings:{}},moderator.jar,403)).status,403);
 eq('Admin cannot promote self to owner',(await post('/api/admin/users/save',{id:admin.id,role:'superadmin'},admin.jar,403)).status,403);
 eq('Admin cannot demote owner',(await post('/api/admin/users/save',{id:ownerId,role:'user'},admin.jar,403)).status,403);
 await assign(learner,'teacher',admin.jar);ok('Admin can grant a teacher role',(await request('/api/auth/status',{jar:learner.jar})).data.permissions.tests);
 await assign(learner,'student');await roleBlocked(learner.jar,403);
 // Test both empty answer handling and real grading without exporting answer keys to public API.
 const test=site.readCms().tests.find(t=>t.enabled!==false&&t.questions?.length);
 eq('Empty submission is not automatically correct',(await post('/api/test/submit',{testId:test.id,answers:[]},teacher.jar)).data.result.score,0);
 eq('Valid staff submission is graded',(await post('/api/test/submit',{testId:test.id,answers:test.questions.map(q=>q.correct)},teacher.jar)).data.result.score,100);
 // Draft cannot overwrite account state, including edits made after draft was created.
 const draft=(await request('/api/admin/export',{jar:jars.owner})).data;
 await post('/api/admin/cms/draft',{cms:draft},jars.owner);
 const late=await makeUser('later');await assign(late,'teacher');
 const settingsBefore=JSON.stringify(site.readCms().settings);const requestsBefore=JSON.stringify(site.readCms().siteRequests);
 const content={...moderatorExport,settings:{hacked:true},users:[{id:learner.id,role:'superadmin',passwordHash:'x'}],siteRequests:[]};
 await post('/api/admin/cms/draft',{cms:content},moderator.jar);await post('/api/admin/cms/publish',{},moderator.jar);
 eq('Moderator publish cannot change settings',JSON.stringify(site.readCms().settings),settingsBefore);
 eq('Moderator publish cannot change requests',JSON.stringify(site.readCms().siteRequests),requestsBefore);
 eq('Moderator publish cannot escalate users',site.readCms().users.find(u=>u.id===learner.id).role,'student');
 await post('/api/admin/cms/publish',{},jars.owner,409);
 const latestContent=(await request('/api/admin/export',{jar:jars.owner})).data;
 await post('/api/admin/cms/draft',{cms:latestContent},jars.owner);
 await post('/api/admin/cms/publish',{},jars.owner);
 ok('Old owner draft preserves subsequently registered account',site.readCms().users.some(u=>u.id===late.id&&u.role==='teacher'));
 eq('Old draft preserves changed owner password',site.readCms().users.find(u=>u.id===ownerId).passwordHash,seedHash);
 eq('Retired legacy site/save cannot overwrite accounts',(await post('/api/admin/site/save',{users:[]},jars.owner,410)).status,410);
 const jar2={};await post('/api/auth/login',{email:teacher.email,password:teacher.password},jar2);
 const newTeacherPassword='TeacherChanged66-'+crypto.randomBytes(12).toString('hex');await post('/api/auth/change-password',{currentPassword:teacher.password,password:newTeacherPassword},teacher.jar);
 eq('Password change revokes other sessions',(await request('/api/auth/status',{jar:jar2})).data.user,null);
 eq('Old password cannot log in',(await post('/api/auth/login',{email:teacher.email,password:teacher.password},{},401)).status,401);
 await assign(teacher,'teacher',jars.owner,false);eq('Disabled account loses session',(await request('/api/auth/status',{jar:teacher.jar})).data.user,null);
 eq('Disabled account cannot log in',(await post('/api/auth/login',{email:teacher.email,password:newTeacherPassword},{},401)).status,401);
 await assign(teacher,'teacher');await post('/api/auth/login',{email:teacher.email,password:newTeacherPassword},teacher.jar);
 const reset=await post('/api/auth/forgot-password',{email:teacher.email});ok('Old dev ENV cannot leak reset links',!reset.data.resetUrl&&!reset.data.resetToken&&!reset.data.token);
 ok('Recovery request recorded for administrator',site.readCms().users.find(u=>u.id===teacher.id).passwordRecoveryRequestedAt);
 eq('Assisted reset needs administrator password',(await post('/api/admin/users/reset-password',{id:teacher.id,currentPassword:'wrong'},jars.owner,400)).status,400);
 const tmpReset=await post('/api/admin/users/reset-password',{id:teacher.id,currentPassword:nextPass},jars.owner);
 ok('Assisted reset returns temporary password once',typeof tmpReset.data.temporaryPassword==='string'&&tmpReset.data.temporaryPassword.length>=20);
 const resetLogin=await post('/api/auth/login',{email:teacher.email,password:tmpReset.data.temporaryPassword},{});eq('Assisted reset forces replacement',resetLogin.data.redirectTo,'/dashboard?setup=1');
 eq('Logout clears session',(await post('/api/auth/logout',{},learner.jar)).status,200);eq('Logged-out status is anonymous',(await request('/api/auth/status',{jar:learner.jar})).data.user,null);
 const secure=await post('/api/auth/login',{email:seed.email,password:nextPass},{},200,{'X-Forwarded-Proto':'https'});ok('HTTPS session has Secure attribute',secure.headers.get('set-cookie').includes('Secure'));
 // Google identity resolver: no network and no simulated claim of a real Google sign-in.
 const g={users:[],auditLog:[]},claim={sub:'google-stable-sub',email:'google@example.test',email_verified:true,given_name:'Maksat',family_name:'Myradow',name:'Maksat Myradow'};
 const gu=site.resolveGoogleAccount(g,claim);eq('New Google account is user',gu.role,'user');eq('Google preserves given and family names',gu.name,'Maksat Myradow');eq('Google email required and stored',gu.email,'google@example.test');
 check('Unverified Google email rejected',()=>assert.throws(()=>site.resolveGoogleAccount(g,{...claim,sub:'unverified',email_verified:false}),e=>e.code==='GOOGLE_EMAIL_UNVERIFIED'));
 check('Missing Google email rejected',()=>assert.throws(()=>site.resolveGoogleAccount(g,{...claim,sub:'missing-email',email:''}),e=>e.code==='GOOGLE_EMAIL_UNVERIFIED'));
 check('Missing Google sub rejected',()=>assert.throws(()=>site.resolveGoogleAccount(g,{...claim,sub:''}),e=>e.code==='GOOGLE_IDENTITY_INVALID'));
 gu.role='teacher';eq('Google login preserves granted role',site.resolveGoogleAccount(g,{...claim,role:'superadmin',email:'changed-at-google@example.test'}).role,'teacher');eq('Stable Google sub does not create duplicate user',g.users.length,1);
 const localUser={id:'local-id',email:'local@example.test',firstName:'Local',lastName:'Owner',name:'Local Owner',role:'superadmin',enabled:true};g.users.push(localUser);
 check('Email alone cannot take over existing local owner',()=>assert.throws(()=>site.resolveGoogleAccount(g,{...claim,sub:'new-google-sub',email:localUser.email}),e=>e.code==='GOOGLE_LINK_REQUIRED'));
 eq('Explicit authenticated Google linking keeps role',site.resolveGoogleAccount(g,{...claim,sub:'new-google-sub',email:localUser.email},localUser.id).role,'superadmin');
 check('Google linking cannot switch to another existing profile',()=>assert.throws(()=>site.resolveGoogleAccount(g,claim,localUser.id),e=>e.code==='GOOGLE_LINK_CONFLICT'));
 const incomplete=site.resolveGoogleAccount(g,{...claim,sub:'no-family',email:'names@example.test',family_name:''});eq('Missing Google surname requires profile completion',Access.afterLogin(incomplete),'/dashboard?setup=1');
 const oauth=await request('/api/auth/google/start',{jar:{}});eq('Google auth starts with redirect',oauth.status,302);const oauthUrl=new URL(oauth.headers.get('location'));ok('Google OAuth uses PKCE S256',oauthUrl.searchParams.get('code_challenge_method')==='S256'&&oauthUrl.searchParams.get('code_challenge'));ok('Google OAuth requests email and profile',oauthUrl.searchParams.get('scope').includes('openid email profile'));
 eq('Unknown callback state does not authenticate',(await request('/api/auth/google/callback?state=forged&code=forged',{jar:{}})).headers.get('location'),'/login?error=GOOGLE_STATE_INVALID');
 // Offline 1C queue and authenticated pull/result protocol in a second isolated process-module instance.
 const contact=await post('/api/contact',{name:'Тестовая заявка',email:'request@example.test',phone:'+99300000000',message:'Offline queue validation',course:'c01'},{},201);
 eq('Application persists while 1C unavailable',contact.data.siteRequest.status,'pending_1c');
 eq('Disabled 1C API is explicitly unavailable',(await request('/api/1c/requests/pending')).status,503);
 process.env.ONE_C_INTEGRATION_ENABLED='true';delete require.cache[require.resolve(path.join(TMP,'server.js'))];const online=require(path.join(TMP,'server.js'));
 oneCServer=http.createServer(online.router);await new Promise(r=>oneCServer.listen(0,'127.0.0.1',r));const oneCBase='http://127.0.0.1:'+oneCServer.address().port;
 eq('1C API still requires token',(await request('/api/1c/requests/pending',{serverBase:oneCBase})).status,401);
 const pending=await request('/api/1c/requests/pending',{serverBase:oneCBase,headers:{Authorization:'Bearer '+oneCToken},status:200});
 ok('1C can receive saved application',pending.data.items.some(i=>i.external_id===contact.data.external_id));
 const registered=await request('/api/1c/requests/result',{serverBase:oneCBase,method:'POST',body:{external_id:contact.data.external_id,success:true,one_c_document_number:'TEST-66'},headers:{Authorization:'Bearer '+oneCToken},status:200});
 eq('1C result updates status',registered.data.status,'registered_in_1c');
 eq('122 tests retained after functional operations',site.readCms().tests.length,122);
 eq('Installed CMS/defaults/queue untouched by tests',hashes(),originalHashes);
 const report={suite:'v66 accounts and permissions',time:new Date().toISOString(),status:'PASS',checks:rows.length,results:rows,google:'Profile/state/PKCE logic tested offline. No live Google credentials or external handshake used.',isolation:'All writes in OS temporary directory; installed runtime and queue hashes unchanged.'};
 if(process.env.KAMIRAN_TEST_REPORT){fs.mkdirSync(path.dirname(process.env.KAMIRAN_TEST_REPORT),{recursive:true});fs.writeFileSync(process.env.KAMIRAN_TEST_REPORT,JSON.stringify(report,null,2));}
 console.log(`Accounts/RBAC integration: PASS (${rows.length} assertions). Original runtime untouched.`);
})().catch(e=>{console.error('Accounts/RBAC FAILED:',e.stack);process.exitCode=1;}).finally(async()=>{
 if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}if(oneCServer){oneCServer.closeAllConnections();await new Promise(r=>oneCServer.close(r));}
 for(const k of Object.keys(process.env))if(!(k in savedEnv))delete process.env[k];Object.assign(process.env,savedEnv);
 fs.rmSync(TMP,{recursive:true,force:true});
});
