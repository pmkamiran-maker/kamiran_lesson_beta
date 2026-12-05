'use strict';
const http = require('http');
const assert = require('assert');
const fs=require('fs'),path=require('path'),os=require('os');
const ROOT=path.resolve(__dirname,'..'),TMP=fs.mkdtempSync(path.join(os.tmpdir(),'kamiran-smoke-68-'));
for(const rel of ['server.js','src'])fs.cpSync(path.join(ROOT,rel),path.join(TMP,rel),{recursive:true});
require('./test-fixture').freshFixtureRuntime(ROOT,TMP);
fs.symlinkSync(path.join(ROOT,'public'),path.join(TMP,'public'),'junction');
process.env.KAMIRAN_SKIP_BOOTSTRAP='1';process.env.ONE_C_INTEGRATION_ENABLED='false';
const {router,readCms}=require(path.join(TMP,'server'));
const server = http.createServer(router);
let port = 0;
const required = ['/', '/catalog', '/courses/c01', '/enterprise', '/tenders', '/construction', '/company', '/news', '/contacts', '/login', '/register', '/dashboard', '/health', '/api/cms', '/api/auth/status'];
const retired = ['/certificates','/online','/online/demo','/videos','/videos/demo','/teaching','/teaching/demo','/api/online/status','/api/admin/online-tests/restore'];
function get(path){return new Promise((resolve,reject)=>{const req=http.get({host:'127.0.0.1',port,path},res=>{let data='';res.setEncoding('utf8');res.on('data',d=>data+=d);res.on('end',()=>resolve({path,status:res.statusCode,body:data,headers:res.headers}));});req.on('error',reject);});}
function walkQuestions(tests){for(const t of tests||[]){for(const q of t.questions||[]){assert.strictEqual(Object.prototype.hasOwnProperty.call(q,'correct'),false,`public test ${t.id} exposes correct answer`);}}}
server.listen(0,'127.0.0.1',async()=>{
  port=server.address().port;
  try{
    const summary=[];
    for(const path of required){const r=await get(path);assert.strictEqual(r.status,200,`${path} expected 200, got ${r.status}`);summary.push(`${path}:200`);}
    for(const path of ['/tests','/tests/t01','/admin','/materials']){const r=await get(path);assert.strictEqual(r.status,302);assert.ok(r.headers.location.startsWith('/login'));summary.push(path+':302');}
    for(const path of retired){const r=await get(path);assert.strictEqual(r.status,404,`${path} expected 404, got ${r.status}`);summary.push(`${path}:404`);}
    const cmsRes=await get('/api/cms');const cms=JSON.parse(cmsRes.body);
    assert.strictEqual(cms.schemaVersion,70,'schemaVersion must be 70');
    assert.strictEqual(cms.version,'70.0.0','CMS version must be 70.0.0');
    assert.strictEqual(cms.settings?.defaultLanguage,'tm','default language must be TM');
    assert.deepStrictEqual(cms.settings?.languageOrder,['tm','ru','en'],'language order must be TM/RU/EN');
    assert.strictEqual((cms.courses||[]).length,18,'18 courses must be preserved');
    assert.strictEqual((cms.materials||[]).length,0,'Materials must not be public');
    assert.strictEqual((cms.tests||[]).length,0,'Tests must not be public');
    assert.strictEqual((cms.news||[]).length,6,'6 news must be preserved');
    assert.strictEqual(cms.onlinePrograms,undefined,'onlinePrograms must not be public');
    assert.strictEqual(cms.onlineProgress,undefined,'onlineProgress must not be public');
    assert.strictEqual(cms.onlineTests,undefined,'onlineTests must not be public');
    assert.strictEqual(cms.videos,undefined,'videos must not be public');
    assert.ok(!(cms.navigation||[]).some(n=>['/online','/videos','/teaching'].includes(n.href)),'retired routes must not be in navigation');
    assert.ok((cms.sections||[]).every(s=>!['online','videos','teaching'].includes(s.page)),'retired pages must not have public sections');
    walkQuestions(cms.tests);assert.strictEqual(readCms().tests.length,122,'122 private tests retained');assert.strictEqual((await get('/api/tests')).status,401);assert.ok(!cms.navigation.some(n=>n.href==='/tests'));
    const courseImages=(cms.courses||[]).map(c=>c.image);
    assert.strictEqual(new Set(courseImages).size,18,'all 18 programme covers must be unique');
    assert.ok(courseImages.every(x=>String(x).startsWith('/img/external/v64/')),'all programme covers must use v64 external photos');
    assert.ok((cms.categories||[]).every(c=>/\.svg$/.test(c.icon||'')),'all categories must retain SVG icons');
    assert.ok((cms.categories||[]).every(c=>String(c.image||'').startsWith('/img/external/v64/')),'all categories must use external photos');
    assert.ok((cms.news||[]).every(n=>String(n.image||'').startsWith('/img/external/v64/')),'all news items must have external photos');
    assert.strictEqual(new Set((cms.news||[]).map(n=>n.image)).size,6,'news photos must be unique');
    assert.strictEqual(cms.mediaLibrary,undefined,'Administrative media library is private');assert.strictEqual(readCms().materials.length,240,'240 private materials retained');
    assert.strictEqual(cms.settings?.visualVersion,'v64-external-real-photo-release','visual version must be v64');
    assert.ok(String(cms.settings?.headerMode||'').startsWith('sticky-unified'),'header mode must be sticky-unified');
    assert.strictEqual((cms.settings?.heroSlides||[]).length,5,'five hero slides required');
    assert.strictEqual(Number(cms.settings?.heroIntervalMs),10000,'hero interval must be 10000 ms');
    assert.strictEqual(new Set((readCms().materials||[]).map(m=>m.image)).size,18,'materials must use 18 thematic photo families');
    assert.ok((cms.tests||[]).every(t=>String(t.image||'').startsWith('/img/external/v64/')),'all tests need real photos');
    assert.strictEqual(cms.settings?.certificateReference?.demoNumber,'0000000','certificate demo number');
    const map=await get('/sitemap.xml');assert.strictEqual(map.status,200);for(const p of ['/catalog','/company','/news','/contacts','/courses/c01','/tenders','/construction'])assert.ok(map.body.includes(p),`sitemap missing ${p}`);for(const p of ['/online','/videos','/teaching','/tests','/materials','/certificates'])assert.ok(!map.body.includes(`<loc>http://127.0.0.1:${port}${p}`),`sitemap contains ${p}`);
    const health=JSON.parse((await get('/health')).body);assert.strictEqual(health.app,`kamiran-training-center-v${require('../package.json').version.split('.')[0]}`);assert.strictEqual(health.version,require('../package.json').version);assert.strictEqual(health.courses,18);
    console.log('Smoke OK');
    console.log(summary.join(' | '));
    console.log(`CMS: courses=${cms.courses.length}, materials=${cms.materials.length}, publicTests=${cms.tests.length}, privateTests=${readCms().tests.length}, news=${cms.news.length}, default=${cms.settings.defaultLanguage}, hero=${cms.settings.heroSlides.length}`);
  }catch(e){console.error('Smoke FAILED:',e.stack||e);process.exitCode=1;}finally{server.close(()=>fs.rmSync(TMP,{recursive:true,force:true}));}
});
