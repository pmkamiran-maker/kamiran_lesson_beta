'use strict';
const fs=require('fs'),path=require('path'),Layout=require('../public/js/cms-layout');
const clone=o=>JSON.parse(JSON.stringify(o));
function migrate(cms){
 if(cms.studioMigration?.version>=68)return false;
 const assets=cms.mediaLibrary||[];
 const assign=(item,name)=>{if(!item||item.image)return;const p='/img/external/v64/'+name+'.jpg',a=assets.find(a=>a.path===p)||{};Object.assign(item,{image:p,imageAlt:a.alt||item.title||{},imagePosition:a.objectPosition||'center',imageFit:'cover',imageSource:a.sourceUrl||'',imageLicense:a.license||'',imageUsage:'tenders photographic content'});};
 const hero=(cms.sections||[]).find(s=>s.id==='tenders_hero');if(hero&&hero.image==='/img/external/v64/blueprint.jpg'){delete hero.image;assign(hero,'cargo-ship-port');if(!hero.eyebrow)hero.eyebrow={tm:'KÄMIRAN · Tenderler we üpjünçilik',ru:'KÄMIRAN · Закупки и снабжение',en:'KÄMIRAN · Procurement and supply'};}
 const scope=(cms.sections||[]).find(s=>s.id==='tenders_scope');
 if(scope){['blueprint','teamwork-factory','official-stamp'].forEach((p,i)=>assign(scope.items?.[i],p));scope.style={columns:3,columnsTablet:2,columnsMobile:1,imageHeight:230,...scope.style};}
 const sector=(cms.sections||[]).find(s=>s.id==='tenders_customers');
 if(sector){const body=sector.body,sub=sector.subtitle;for(const lang of ['tm','ru','en'])if(body&&sub&&body[lang]===sub[lang])sub[lang]='';if(sector.type==='html'&&!Object.values(body||{}).some(v=>/<[a-z]/i.test(String(v)))){sector.type='split';assign(sector,'refinery-plant');}}
 cms.studioMigration={version:68,appliedAt:new Date().toISOString()};cms.schemaVersion=68;cms.version='68.0.0';return true;
}
function migrateFile(file,cms){if(migrate(cms)){const dir=path.join(path.dirname(file),'backups');fs.mkdirSync(dir,{recursive:true});if(fs.existsSync(file))fs.copyFileSync(file,path.join(dir,path.basename(file,'.json')+'-before-v68-'+Date.now()+'.json'));const tmp=file+'.v68.tmp';fs.writeFileSync(tmp,JSON.stringify(cms,null,2));fs.renameSync(tmp,file);}return cms;}
function validate(cms){for(const s of cms.sections||[]){s.style=Layout.normalize(s.style);if(s.attachments!==undefined){if(!Array.isArray(s.attachments)||s.attachments.length>30)throw Object.assign(new Error('At most 30 files per section'),{statusCode:400});s.attachments=s.attachments.map(a=>({id:String(a.id||''),name:String(a.name||'').slice(0,250),label:typeof a.label==='object'?{tm:String(a.label.tm||''),ru:String(a.label.ru||''),en:String(a.label.en||'')}:String(a.label||'')})).filter(a=>/^[a-f0-9-]{36}$/.test(a.id));}}}
module.exports={migrate,migrateFile,validate};
