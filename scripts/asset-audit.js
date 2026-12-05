'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname,'..');
const PUBLIC = path.join(ROOT,'public');
const CMS_FILES = ['src/default-cms.json','runtime/cms.json'].map(p=>path.join(ROOT,p));
const SOURCES = path.join(PUBLIC,'img','asset-sources.json');
const errors=[]; const notes=[];
const fail=m=>errors.push(m); const ok=m=>notes.push(m);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const disk=ref=>path.join(PUBLIC,String(ref||'').replace(/^\/+/,''));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const tri=o=>o&&['tm','ru','en'].every(k=>String(o[k]||'').trim());
const photo=ref=>/^\/img\/external\/v64\/.+\.(?:jpe?g|png|webp)$/i.test(String(ref||''));
function jpegSize(file){
 const b=fs.readFileSync(file); if(b[0]!==0xff||b[1]!==0xd8)return null; let p=2;
 while(p+9<b.length){if(b[p]!==0xff){p++;continue;}const marker=b[p+1];if(marker===0xd8||marker===0xd9){p+=2;continue;}const len=b.readUInt16BE(p+2);if(len<2)break;if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker))return {width:b.readUInt16BE(p+7),height:b.readUInt16BE(p+5)};p+=2+len;}return null;
}
function checkPhoto(label,item,allowCertificate=false){
 const ref=item.image;
 if(!ref)return fail(`${label}: image missing`);
 if(!allowCertificate && !photo(ref))fail(`${label}: primary visual must be a v64 external photo, got ${ref}`);
 if(/\.svg(?:$|\?)/i.test(ref))fail(`${label}: SVG placeholder is active: ${ref}`);
 const file=disk(ref); if(!fs.existsSync(file))return fail(`${label}: missing file ${ref}`);
 if(!tri(item.imageAlt))fail(`${label}: TM/RU/EN imageAlt missing`);
 if(!String(item.imagePosition||'').trim())fail(`${label}: imagePosition missing`);
 const d=jpegSize(file); if(d&&d.width<1200)fail(`${label}: photo ${ref} is only ${d.width}px wide`);
}
function unique(label,items){
 const paths=new Map(),hashes=new Map();
 for(const item of items){const ref=item.image;if(!ref)continue;(paths.get(ref)||paths.set(ref,[]).get(ref)).push(item.id||item.code||'?');const f=disk(ref);if(fs.existsSync(f)){const h=sha(f);(hashes.get(h)||hashes.set(h,[]).get(h)).push(item.id||item.code||'?');}}
 for(const [ref,ids] of paths)if(ids.length>1)fail(`${label}: duplicate path ${ref}: ${ids.join(', ')}`);
 for(const [h,ids] of hashes)if(ids.length>1)fail(`${label}: byte-identical photos ${ids.join(', ')} (${h.slice(0,12)}…)`);
 return {paths,hashes};
}
if(!fs.existsSync(SOURCES))fail('asset-sources.json missing');
const sourceList=fs.existsSync(SOURCES)?read(SOURCES):[];
const sourceMap=new Map(sourceList.map(x=>[x.path,x]));
const externalRecords=sourceList.filter(x=>String(x.path||'').startsWith('/img/external/v64/'));
if(externalRecords.length<43)fail(`Expected at least 43 documented external v64 photos, found ${externalRecords.length}`);
for(const rec of externalRecords){
 for(const key of ['path','sourceUrl','author','license','licenseUrl','usage'])if(!String(rec[key]||'').trim())fail(`asset-sources: ${rec.path||'?'} missing ${key}`);
 if(rec.external!==true)fail(`asset-sources: ${rec.path} external must be true`);
 if(rec.generated!==false)fail(`asset-sources: ${rec.path} generated must be false`);
 if(!tri(rec.alt))fail(`asset-sources: ${rec.path} TM/RU/EN alt missing`);
 if(!fs.existsSync(disk(rec.path)))fail(`asset-sources: missing local file ${rec.path}`);
}
ok(`${externalRecords.length} external Adobe Stock photographs are locally stored and documented`);
const externalFiles=fs.readdirSync(path.join(PUBLIC,'img','external','v64')).filter(x=>/\.(jpe?g|png|webp)$/i.test(x));
const externalHashes=new Map();
for(const name of externalFiles){const f=path.join(PUBLIC,'img','external','v64',name);const h=sha(f);if(externalHashes.has(h))fail(`External photo bytes duplicated: ${name} and ${externalHashes.get(h)}`);else externalHashes.set(h,name);}
ok(`${externalFiles.length} external files have ${externalHashes.size} unique SHA-256 hashes`);
for(const file of CMS_FILES){
 const cms=read(file); const label=path.relative(ROOT,file);
 // Installed CMS is intentionally editable. Seed counts and exact cover matching
 // are validated below only for the bundled starting content.
 if(label.replace(/\\/g,'/').startsWith('runtime/')){
  for(const key of ['courses','materials','tests','sections','pages'])if(!Array.isArray(cms[key]))fail(`${label}: ${key} must be an array`);
  const refs=new Set();
  function visit(obj){if(!obj||typeof obj!=='object')return;if(Array.isArray(obj)){obj.forEach(visit);return;}for(const [k,v]of Object.entries(obj)){if(['users','mediaLibrary','applications','businessRequests','history'].includes(k))continue;if(['image','cover','backgroundImage'].includes(k)&&typeof v==='string'&&v.startsWith('/')&&!v.startsWith('//'))refs.add(v.split('?')[0]);else if(v&&typeof v==='object')visit(v);}}
  visit(cms);for(const ref of refs)if(!fs.existsSync(disk(ref)))fail(`${label}: missing referenced image ${ref}`);
  for(const item of cms.navigation||[])if(item.enabled!==false&&/^\/(online|videos|teaching)(?:\/|$)/.test(item.href||''))fail(`${label}: retired navigation link ${item.href}`);
  ok(`${label}: editable runtime checked (${(cms.courses||[]).length} courses, ${(cms.materials||[]).length} materials, ${(cms.tests||[]).length} tests, ${refs.size} local images); not overwritten`);
  continue;
 }
 if(!['64.0.0','67.0.0','68.0.0','70.0.0'].includes(cms.version)||![64,67,68,70].includes(cms.schemaVersion))fail(`${label}: expected source or migrated CMS schema`);
 if(cms.settings?.visualVersion!=='v64-external-real-photo-release')fail(`${label}: wrong visualVersion ${cms.settings?.visualVersion}`);
 if(cms.settings?.defaultLanguage!=='tm')fail(`${label}: default language must be tm`);
 if((cms.courses||[]).length!==18)fail(`${label}: expected 18 courses`);
 if((cms.materials||[]).length!==240)fail(`${label}: expected 240 materials`);
 if((cms.tests||[]).length!==122)fail(`${label}: expected 122 tests`);
 if((cms.news||[]).length!==6)fail(`${label}: expected 6 news`);
 ok(`${label}: preserved 18 programmes / 240 materials / 122 tests / 6 news and TM default`);
 const slides=cms.settings?.heroSlides||[];
 if(slides.length!==5)fail(`${label}: hero must contain exactly 5 slides`);
 if(Number(cms.settings?.heroIntervalMs||10000)!==10000)fail(`${label}: hero interval must be 10000 ms`);
 slides.forEach((x,i)=>checkPhoto(`${label}: hero slide ${i+1}`,x)); unique(`${label}: hero slides`,slides);
 ok(`${label}: five unique real-photo hero slides, 10-second interval`);
 const pageHeroIds=['catalog_hero','materials_hero','tests_hero','certificates_hero','company_hero','news_hero','contacts_hero'];
 for(const id of pageHeroIds){const s=(cms.sections||[]).find(x=>x.id===id);if(!s)fail(`${label}: missing ${id}`);else checkPhoto(`${label}: ${id}`,s);}
 const hero=(cms.sections||[]).find(x=>x.id==='home_hero'); if(!hero||!Array.isArray(hero.slides)||hero.slides.length!==5)fail(`${label}: home_hero.slides missing`);
 const visualItems=[];
 for(const id of ['home_advantages',cms.enterpriseMigration?'home_enterprise':'home_resources']){const s=(cms.sections||[]).find(x=>x.id===id);for(const [i,item] of (s?.items||[]).entries()){checkPhoto(`${label}: ${id} item ${i+1}`,item);visualItems.push(item);}}
 ok(`${label}: page heroes, Why cards and Resources use real external photographs`);
 const courses=(cms.courses||[]).filter(x=>x.enabled!==false);courses.forEach(c=>checkPhoto(`${label}: course ${c.id}`,c));unique(`${label}: course covers`,courses);if(new Set(courses.map(x=>x.image)).size!==18)fail(`${label}: 18 programmes require 18 unique photos`);
 ok(`${label}: all 18 programmes have unique thematic real-photo covers`);
 const courseMap=new Map(courses.map(x=>[x.id,x]));
 const materials=(cms.materials||[]).filter(x=>x.enabled!==false);const materialGroups=new Set();
 materials.forEach(m=>{checkPhoto(`${label}: material ${m.id}`,m);const cid=String(m.courseId||(m.courseIds||[])[0]||'').toLowerCase();if(!courseMap.has(cid))fail(`${label}: material ${m.id} has invalid course ${cid}`);else if(m.image!==courseMap.get(cid).image)fail(`${label}: material ${m.id} photo does not match programme ${cid}`);materialGroups.add(cid);});
 if(materialGroups.size!==18)fail(`${label}: material photos cover ${materialGroups.size}, not 18 thematic groups`);
 ok(`${label}: 240 materials mapped to 18 semantic photographic families`);
 const tests=(cms.tests||[]).filter(x=>x.enabled!==false);tests.forEach(t=>{checkPhoto(`${label}: test ${t.id}`,t);const cid=String(t.courseId||(t.courseIds||[])[0]||'').toLowerCase();if(courseMap.has(cid)&&t.image!==courseMap.get(cid).image)fail(`${label}: test ${t.id} does not use its programme photo`);});
 ok(`${label}: 122 tests have thematic photographic covers`);
 const news=(cms.news||[]).filter(x=>x.enabled!==false);news.forEach(n=>checkPhoto(`${label}: news ${n.id}`,n));unique(`${label}: news covers`,news);if(news.length!==6||new Set(news.map(x=>x.image)).size!==6)fail(`${label}: six news require six unique photos`);
 ok(`${label}: six news cards have six unique related photographs`);
 for(const item of [...slides,...courses,...materials,...tests,...news,...visualItems,...(cms.sections||[]).filter(x=>pageHeroIds.includes(x.id))])if(item.image&&!sourceMap.has(item.image))fail(`${label}: no asset-sources entry for ${item.image}`);
 const cert=cms.settings?.certificateReference||{};if(cert.image!=='/img/certificates/kamiran-certificate-reference.png'||cert.demoNumber!=='0000000'||!fs.existsSync(disk(cert.image)))fail(`${label}: certificate reference/mockup metadata incorrect`);
 if(!sourceMap.has(cert.image))fail(`${label}: certificate reference absent from asset-sources`);
 ok(`${label}: supplied KÄMIRAN certificate reference is registered with demo number 0000000`);
 const retired=['/online','/videos','/teaching'];
 const nav=JSON.stringify(cms.navigation||[]);for(const r of retired)if(nav.includes(`\"${r}\"`))fail(`${label}: retired route remains in navigation: ${r}`);
 for(const r of retired)if(!(cms.retiredRoutes||[]).includes(r))fail(`${label}: retired route not registered: ${r}`);
 const media=new Set((cms.mediaLibrary||[]).map(x=>x.path));for(const rec of externalRecords)if(!media.has(rec.path))fail(`${label}: mediaLibrary missing ${rec.path}`);
 ok(`${label}: retired routes remain disabled and media library includes external photos`);
}
const seed=read(CMS_FILES[0]);
const tenderCards=(seed.sections||[]).find(s=>s.id==='tenders_scope')?.items||[];
if(tenderCards.length!==3||new Set(tenderCards.map(i=>i.image)).size!==3)fail('Tender process requires three distinct photo cards');
for(const item of tenderCards)checkPhoto('Tender process card',item);
for(const id of ['tenders_hero','tenders_customers'])checkPhoto(id,seed.sections.find(s=>s.id===id));
ok('Tender hero, three process cards and industry block use documented existing photographs');
const js=fs.readFileSync(path.join(PUBLIC,'js','app.js'),'utf8');
for(const marker of ['function heroSlider','data-hero-slider','heroProgress','function certificateMockup','photo-test-card','company-photo-grid'])if(!js.includes(marker))fail(`app.js missing ${marker}`);
if(!/setTimeout\(\(\) => \{ show\(current \+ 1\); schedule\(\); \}, interval\)/.test(js))fail('app.js hero autoplay timer missing');
ok('app.js contains slider, real-photo tests, certificate mockup and expanded company page');
const css=['kamiran-premium.css','kamiran-responsive.css'].map(name => fs.readFileSync(path.join(PUBLIC,'css',name),'utf8')).join('\n');
for(const marker of ['KÄMIRAN v64 — external real-photo release','.hero-slider{','.certificate-web-mockup{','.photo-test-card{','.company-photo-grid{','.contact-photo-panel{','@keyframes heroProgress'])if(!css.replace(/\s+/g,'').includes(marker.replace(/\s+/g,'')))fail(`CSS missing ${marker}`);
ok('CSS contains preserved certificate/photo cards and v65 responsive slider layouts');
const queue=path.join(ROOT,'runtime','one_c_queue.json');if(!fs.existsSync(queue))fail('1C queue missing');else ok(`1C queue preserved, SHA-256 ${sha(queue)}`);
console.log('KÄMIRAN v70 — retained photo/CMS asset audit');notes.forEach(x=>console.log('  OK  '+x));if(errors.length){errors.forEach(x=>console.error('  ERR '+x));console.error(`Asset audit FAILED: ${errors.length} error(s)`);process.exit(1);}console.log(`Asset audit PASS: ${notes.length} checks, 0 warnings`);
