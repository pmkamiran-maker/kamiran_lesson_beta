'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const Defaults=require('./editor-defaults.json'),Schema=require('../public/js/editor-schema');
const clone=o=>JSON.parse(JSON.stringify(o));
const tri=(tm,ru,en)=>({tm,ru,en});
const has=v=>v&&Object.values(v).some(x=>String(x).trim());
function migrate(c){
 if(c.editorMigration?.version>=70)return false;
 const settings=c.settings||{},sections=c.sections||[],find=id=>sections.find(s=>s.id===id);
 // One-time requested shutdown, never reapplied after an administrator intentionally re-enables it.
 const cert=(c.pages||[]).find(p=>p.id==='certificates'||p.path==='/certificates');if(cert)cert.enabled=false;
 for(const n of c.navigation||[])if(/^\/certificates(?:[/?#]|$)/.test(n.href||''))n.enabled=false;
 for(const s of sections){if(s.page==='certificates'||s.type==='certificate')s.enabled=false;}
 // Move formerly hard-coded descriptive sections into their actual editable content objects.
 const convert=(id,patch)=>{const s=find(id);if(!s||s.type!=='builtin')return;const extra={...patch};if(has(s.title))extra.title=s.title;if(has(s.subtitle))extra.subtitle=s.subtitle;if(has(s.body))extra.body=s.body;if(s.image)extra.image=s.image;if(s.items?.length)extra.items=s.items;if(s.buttons?.length)extra.buttons=s.buttons;Object.assign(s,extra);delete s.component;delete s.componentIndex;};
 const text={};for(const l of ['tm','ru','en'])text[l]=[settings.companyAbout?.[l],settings.deliveryText?.[l]].filter(Boolean).join('\n\n');
 convert('body_company',{type:'split',title:tri('KÄMIRAN okuw merkezi','Учебный центр KÄMIRAN','KÄMIRAN Training Center'),body:text,image:'/img/external/v64/teamwork-factory.jpg',imageAlt:tri('Önümçilik hünärmenleri','Специалисты на производстве','Industrial specialists'),items:[],buttons:[{href:'/contacts',label:tri('Habarlaşmak','Связаться с нами','Contact us'),style:'primary'}]});
 convert('body_company_1',{type:'gallery',title:tri('Okuw merkezi iş ýüzünde','Учебный центр в работе','The training center in action'),subtitle:tri('Okuw, önümçilik gurşawy we taýýarlyk.','Обучение, производственная среда и подготовка.','Training, industrial context and preparation.'),items:clone(c.gallery||[]).map(i=>({...i,text:i.text||i.description||{}}))});
 convert('body_company_2',{type:'stats',title:tri('Tejribe we mümkinçilikler','Опыт и учебные возможности','Experience and training capabilities'),subtitle:clone(settings.deliveryText||{}),items:clone(settings.stats||[])});
 convert('body_company_3',{type:'cards',title:tri('Kärhanalar üçin okuw ulgamy','Обучение для предприятий','Training for enterprises'),subtitle:clone(settings.companyAbout||{}),items:clone(c.companyFeatures||[]),style:{columns:3,columnsTablet:2,columnsMobile:1,...find('body_company_3')?.style}});
 convert('body_contacts',{type:'split',title:tri('Okuw formatyny kesgitläliň','Согласуем формат обучения','Coordinate your training'),body:tri(Defaults.tm.contactLead,Defaults.ru.contactLead,Defaults.en.contactLead),image:'/img/external/v64/business-meeting.jpg',imageAlt:tri('Korporatiw maslahat','Корпоративная консультация','Corporate consultation')});
 const contact=find('body_contacts_1');if(contact&&!contact.data)contact.data={contacts:clone(settings.contacts||{})};
 // Human-readable block labels plus page-local translations for all functional content.
 for(const p of c.pages||[]){p.copy=p.copy||{};for(const key of new Set([...Schema.keyGroups.common,...(Schema.keyGroups[p.id]||[])])){
   if(p.copy[key]===undefined)p.copy[key]=Object.fromEntries(['tm','ru','en'].map(l=>[l,c.uiLabels?.[l]?.[key]??Defaults[l]?.[key]??key]));
 }}
 for(const s of sections){s.style=s.style||{};if(!s.editorLabel)s.editorLabel=s.title||Schema.pages[s.page]||s.id;}
 c.editorMigration={version:70,at:new Date().toISOString()};c.schemaVersion=70;c.version='70.0.0';return true;
}
function migrateFile(file,c){if(migrate(c)){const dir=path.join(path.dirname(file),'backups');fs.mkdirSync(dir,{recursive:true});if(fs.existsSync(file))fs.copyFileSync(file,path.join(dir,path.basename(file,'.json')+'-before-v70-'+Date.now()+'-'+crypto.randomBytes(3).toString('hex')+'.json'));const tmp=file+'.v70-'+process.pid+'.tmp';fs.writeFileSync(tmp,JSON.stringify(c,null,2));fs.renameSync(tmp,file);}return c;}
function certificateEnabled(c){return(c.pages||[]).some(p=>p.path==='/certificates'&&p.enabled!==false);}
function validate(c){
 for(const s of c.sections||[]){
  if(s.videos!==undefined){if(!Array.isArray(s.videos)||s.videos.length>12)throw Object.assign(new Error('Maximum 12 videos per section'),{statusCode:400});s.videos=s.videos.map(v=>({id:String(v.id||''),name:String(v.name||'').slice(0,180),title:tri(String(v.title?.tm||''),String(v.title?.ru||''),String(v.title?.en||'')),poster:/^\/img\//.test(v.poster||'')?String(v.poster):'',muted:v.muted===true,loop:v.loop===true})).filter(v=>/^[a-f0-9-]{36}$/.test(v.id));}
  if(s.data&&s.type==='builtin'&&(s.component||s.page)==='contacts'){
   const d=s.data.contacts||{};s.data={contacts:{phones:(Array.isArray(d.phones)?d.phones:[]).map(v=>String(v).slice(0,100)),emails:(Array.isArray(d.emails)?d.emails:[]).map(v=>String(v).slice(0,200)),address:typeof d.address==='object'?tri(String(d.address.tm||''),String(d.address.ru||''),String(d.address.en||'')):String(d.address||'')}};
  }
 }
}
module.exports={migrate,migrateFile,certificateEnabled,validate};
