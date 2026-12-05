'use strict';
// v67: publication, audience and programme access policies shared by all HTTP paths.
const fs=require('fs'), path=require('path'), crypto=require('crypto');
const Access=require('./access-control');
const clone=x=>JSON.parse(JSON.stringify(x));
const tri=(tm,ru,en)=>({tm,ru,en});
const now=()=>new Date().toISOString();
const photo=n=>'/img/external/v64/'+n+'.jpg';
const reserved=new Set(['api','admin','login','register','dashboard','forgot-password','reset-password','health','online','videos','teaching','materials','tests','catalog','company','contacts','certificates','news','courses','documents','files','img','css','js','src','runtime','docs']);
function safeRoute(value){return typeof value==='string' && /^\/[a-z][a-z0-9-]{1,63}$/.test(value) && !reserved.has(value.slice(1));}
function approvedIds(user){return (user?.programmeAccess||[]).filter(x=>x.status==='approved').map(x=>x.courseId);}
function canMaterials(user){return Access.permissions(user).fullCms || (Access.ready(user)&&['student','teacher'].includes(user.role)&&approvedIds(user).length>0);}
function coursesFor(item){return [...new Set([...(item.courseIds||[]),item.courseId].filter(Boolean))];}
function canMaterial(user,item){if(!item||item.enabled===false)return false;if(Access.permissions(user).fullCms)return true;if(!canMaterials(user))return false;const ids=coursesFor(item);return ids.length>0&&ids.some(x=>approvedIds(user).includes(x));}
function audienceOK(item,user,{preview=false}={}){
  if(!item)return false;
  if(preview&&Access.permissions(user).fullCms)return true;
  if(item.enabled===false)return false;
  if(Access.permissions(user).fullCms)return true;
  if(!Array.isArray(item.audience))return true;
  const role=Access.active(user)?user.role:'guest';
  return item.audience.includes(role)||Boolean(Access.active(user)&&item.audience.includes('authenticated'));
}
function pageAllowed(cms,url,user,opts={}){
 const normalized=url.startsWith('/courses/')?'/catalog':url;
 const page=(cms.pages||[]).filter(p=>p.path===normalized||(p.path!=='/'&&normalized.startsWith(p.path+'/'))).sort((a,b)=>b.path.length-a.path.length)[0];
 return !page||audienceOK(page,user,opts);
}
function pathOf(value){try{return decodeURIComponent(new URL(String(value),'http://local').pathname).replace(/\\/g,'/').replace(/\/{2,}/g,'/');}catch{return '';}}
function filePaths(item){const out=[];for(const [k,v]of Object.entries(item||{}))if(/^(fileUrl|fileUrls|url|src|downloadUrl|htmlUrl)$/i.test(k)){
 if(typeof v==='string'&&v.startsWith('/'))out.push(pathOf(v));else if(v&&typeof v==='object')for(const u of Object.values(v))if(typeof u==='string'&&u.startsWith('/'))out.push(pathOf(u));
 }return out;}
function fileAccess(cms,user,url){
 url=pathOf(url);
 const matches=(cms.materials||[]).filter(m=>filePaths(m).includes(url));
 if(matches.length)return {protected:true,allowed:pageAllowed(cms,'/materials',user)&&matches.some(m=>canMaterial(user,m))};
 if(/^\/materials\//.test(url))return {protected:true,allowed:Access.permissions(user).fullCms};
 return {protected:false,allowed:true};
}
function filterPublic(out,original,user,{preview=false}={}){
 out.permissions={...out.permissions,materials:canMaterials(user)};
 out.materials=pageAllowed(original,'/materials',user,{preview})?(original.materials||[]).filter(m=>canMaterial(user,m)):[];
 if(!pageAllowed(original,'/tests',user,{preview}))out.tests=[];
 if(!pageAllowed(original,'/news',user,{preview}))out.news=[];
 if(!pageAllowed(original,'/catalog',user,{preview}))out.courses=[];
 out.publishedRevision=original.contentRevision||0;out.certificates=[];delete out.businessRequests;delete out.contentRevision;delete out._draftRevision;delete out._baseRevision;
 delete out.enterpriseMigration;delete out.mediaLibrary;
 out.pages=(out.pages||[]).filter(p=>audienceOK(p,user,{preview}));
 const forbidden=new Set((original.pages||[]).filter(p=>!audienceOK(p,user,{preview})).map(p=>p.path));
 function prune(v){
  if(Array.isArray(v))return v.map(prune).filter(x=>x!==undefined);
  if(v&&typeof v==='object'){
   if(!audienceOK(v,user,{preview}))return undefined;
   if(v.page&&forbidden.has(v.page==='home'?'/':'/'+v.page))return undefined;
   for(const k of ['href','url','link'])if(typeof v[k]==='string'){
    const p=pathOf(v[k]);if(forbidden.has(p))return undefined;
    if(/^\/materials(?:\/|$)/.test(p)&&!canMaterials(user))return undefined;
   }
   const r={};for(const[k,x]of Object.entries(v)){const c=prune(x);if(c!==undefined)r[k]=c;}return r;
  }return v;
 }
 return prune(out)||{};
}
function validateCms(cms){
 if(!Array.isArray(cms.sections)||!Array.isArray(cms.navigation))throw Object.assign(new Error('Invalid CMS structure'),{statusCode:400});
 const ids=new Set();for(const s of cms.sections){if(!s.id||ids.has(s.id))throw Object.assign(new Error('Section IDs must be unique'),{statusCode:400});ids.add(s.id);if(s.audience&&!Array.isArray(s.audience))throw Object.assign(new Error('Invalid audience'),{statusCode:400});}
 const routes=new Set();for(const p of cms.pages||[]){
  const built=['/','/catalog','/materials','/tests','/certificates','/company','/news','/contacts'];
  if(!built.includes(p.path)&&!safeRoute(p.path))throw Object.assign(new Error('Invalid or reserved page URL: '+p.path),{statusCode:400});
  if(routes.has(p.path))throw Object.assign(new Error('Page URL already exists'),{statusCode:400});routes.add(p.path);
 }
}
function scrubOnsite(value){
 if(Array.isArray(value))return value.filter(x=>x!=='onsite').map(scrubOnsite);
 if(value&&typeof value==='object'){const out={};for(const[k,v]of Object.entries(value))out[k]=scrubOnsite(v);return out;}
 if(typeof value!=='string')return value;
 return value.replace(/выездное обучение/gi,'очное обучение').replace(/выездного обучения/gi,'очного обучения').replace(/корпоративное и выездное/gi,'очное и корпоративное').replace(/на территории заказчика/gi,'на учебной площадке').replace(/на площадке заказчика/gi,'на учебной площадке').replace(/göçme format/gi,'okuw merkezinde').replace(/göçme okuw/gi,'göni okuw').replace(/göçme/gi,'göni').replace(/müşderiniň çäginde/gi,'okuw merkezinde').replace(/sargytçynyň çäginde/gi,'okuw merkezinde').replace(/onsite training/gi,'classroom training').replace(/onsite delivery/gi,'classroom delivery').replace(/onsite/gi,'classroom').replace(/at customer site/gi,'at the training venue').replace(/your site/gi,'our training venue').replace(/customer premises/gi,'training venues').replace(/classroom, corporate and classroom training/gi,'classroom training for individuals and corporate groups').replace(/очное, корпоративное и очное обучение/gi,'очное обучение индивидуальных слушателей и корпоративных групп').replace(/okuw merkezinde ýa-da okuw merkezinde/gi,'bellenen okuw meýdançalarynda');
}
function section(id,page,type,order,title,body,extra={}){return {id,page,type,order,enabled:true,title,subtitle:body,body,buttons:[],items:[],background:'white',...extra};}
function migrate(cms){
 if(cms.enterpriseMigration?.version>=67)return false;
 for(const k of ['settings','sections','courses','companyFeatures'])if(cms[k])cms[k]=scrubOnsite(cms[k]);
 cms.settings=cms.settings||{};
 cms.settings.certificateIntro=tri('Şahadatnamany diňleýjiniň ady we familiýasy ýa-da belgisi boýunça tapyň.','Найдите сертификат по имени и фамилии ученика или по номеру.','Find a certificate by the learner’s first and last name or its number.');
 if(cms.settings.certificateSteps?.[0])cms.settings.certificateSteps[0]={title:tri('Adyny we familiýasyny giriziň','Введите имя и фамилию','Enter first and last name'),text:tri('Diňleýjiniň maglumatlaryny ýa-da şahadatnama belgisini ýazyň.','Укажите ФИО ученика или номер сертификата.','Enter the learner’s name or certificate number.')};
 for(const part of cms.sections||[])if(part.page==='certificates'&&part.type==='pageHero')part.subtitle=cms.settings.certificateIntro;
 cms.pages=cms.pages||[];
 const basic=[['home','/','Baş sahypa','Главная','Home'],['catalog','/catalog','Maksatnamalar','Программы','Programmes'],['materials','/materials','Materiallar','Материалы','Materials'],['tests','/tests','Testler','Тесты','Tests'],['certificates','/certificates','Şahadatnamalar','Сертификаты','Certificates'],['company','/company','Merkez barada','О центре','About'],['news','/news','Habarlar','Новости','News'],['contacts','/contacts','Habarlaşmak','Контакты','Contacts'],['enterprise','/enterprise','Kärhana barada','Об ИП «Камиран»','KÄMIRAN enterprise'],['tenders','/tenders','Tenderler','Тендерное направление','Tender services'],['construction','/construction','Gurluşyk','Строительство','Construction']];
 for(const[id,url,tm,ru,en]of basic){if(!cms.pages.some(p=>p.path===url))cms.pages.push({id,path:url,title:tri(tm,ru,en),enabled:true,audience:['guest','authenticated'],order:cms.pages.length*10});
  if(!['home','enterprise','tenders','construction'].includes(id)&&!cms.sections.some(s=>s.page===id&&s.type==='builtin')){
 const count=id==='company'?4:id==='contacts'?2:1;
 for(let k=0;k<count;k++)cms.sections.push(section('body_'+id+(k?'_'+k:''),id,'builtin',50+k*10,k===0?tri(tm,ru,en):tri('','',''),tri('','',''),{component:id,componentIndex:k}));
 }
 }
 cms.sections=cms.sections.filter(s=>s.id!=='home_resources');
 const buttonsFor=(url,tm,ru,en)=>[{href:url,label:tri(tm,ru,en),style:'accent'}];
 const businessItems=[
  {title:tri('Tenderler we üpjünçilik','Тендеры и снабжение','Tenders and procurement'),text:tri('Tehniki talaplary öwrenmek, üpjün edijileri saýlamak we teklipleri taýýarlamak.','Изучение технических требований, подбор поставщиков и подготовка предложений для корпоративных закупок.','Technical requirement review, supplier selection and preparation of corporate procurement offers.'),href:'/tenders',image:photo('blueprint'),icon:'document'},
  {title:tri('Gurluşyk işleri','Строительные работы','Construction services'),text:tri('Ýaşaýyş we täjirçilik desgalary, inženerçilik ulgamlary we abatlaýyş.','Жилые и коммерческие объекты, инженерная инфраструктура, ремонт и реконструкция.','Residential and commercial facilities, civil infrastructure, renovation and restoration.'),href:'/construction',image:photo('construction-safety'),icon:'building'}
 ];
 // Resolve the construction photograph from the existing course rather than inventing a path.
 businessItems[1].image=(cms.courses||[]).find(x=>x.id==='c09')?.image||photo('business-meeting');
 cms.sections.push(section('home_enterprise','home','cards',75,tri('KÄMIRAN — okuw bilen çäklenmeýäris','ИП «Камиран»: другие направления','KÄMIRAN — beyond training'),tri('Tenderler, üpjünçilik we gurluşyk işleri.','Тендерное направление, снабжение и строительство.','Tender services, procurement and construction.'),{items:businessItems,buttons:buttonsFor('/enterprise','Kärhana barada','Об индивидуальном предприятии','About the enterprise')}));
 const enterpriseIntro=tri('«KÄMIRAN» hususy kärhanasy okuw, üpjünçilik we gurluşyk ugurlaryny birleşdirýär. Her ugur boýunça aýratyn ýüz tutup bilersiňiz.','ИП «Камиран» объединяет учебный центр, тендерное направление и строительство. Для каждого направления предусмотрены отдельная форма обращения и ответственная команда.','KÄMIRAN Individual Enterprise brings together professional training, tender services and construction. Each service has a separate enquiry form and responsible team.');
 cms.sections.push(section('enterprise_intro','enterprise','pageHero',10,tri('«KÄMIRAN» hususy kärhanasy','Индивидуальное предприятие «Камиран»','KÄMIRAN Individual Enterprise'),enterpriseIntro,{image:photo('business-meeting')}));
 cms.sections.push(section('enterprise_services','enterprise','cards',20,tri('Biziň ugurlarymyz','Направления деятельности','Our services'),enterpriseIntro,{items:[{title:tri('Okuw merkezi','Учебный центр','Training center'),text:tri('18 maksatnama. Göni we korporatiw toparlar üçin okuw.','18 программ. Очная подготовка и обучение корпоративных групп на учебных площадках.','18 programmes. Classroom training for individuals and corporate groups at training venues.'),image:photo('corporate-classroom'),href:'/contacts',icon:'book'},...businessItems]}));
 // Use existing available assets for the training card.
 cms.sections.at(-1).items[0].image=cms.sections.find(s=>s.id==='home_hero')?.slides?.[4]?.image||photo('business-meeting');
 cms.sections.push(section('tenders_hero','tenders','pageHero',10,tri('Tenderler we üpjünçilik','Тендерное направление и снабжение','Tender services and procurement'),tri('Korporatiw we döwlet satyn alyşlary boýunça iş.','Работа с закупочными запросами корпоративных и государственных заказчиков.','Procurement enquiries for corporate and public-sector customers.'),{image:photo('blueprint')}));
 cms.sections.push(section('tenders_scope','tenders','cards',20,tri('Nähili işleýäris','Как мы работаем','How we work'),tri('Tehniki talapdan teklibe çenli.','От технического требования до подготовленного предложения.','From technical requirements to a prepared proposal.'),{items:[
 {title:tri('Talaplary öwrenmek','Анализ запроса','Requirement review'),text:tri('Spesifikasiýa, möçber we möhletler öwrenilýär.','Изучаем спецификацию, объём поставки, сроки и требования к документации.','Review specifications, scope, schedules and documentation requirements.'),icon:'document'},
 {title:tri('Üpjin edijiler','Подбор поставщиков','Supplier selection'),text:tri('Öndürijiler we üpjün edijiler bilen tehniki maglumatlar ylalaşylýar.','Согласуем технические данные с производителями и поставщиками.','Coordinate technical details with manufacturers and suppliers.'),icon:'building'},
 {title:tri('Teklipler','Подготовка предложения','Proposal preparation'),text:tri('Tehniki we täjirçilik maglumatlary bir ýere jemlenýär.','Готовим техническую и коммерческую части предложения и сопроводительные документы.','Prepare technical and commercial offers with supporting documentation.'),icon:'check'}]}));
 cms.sections.push(section('tenders_customers','tenders','html',30,tri('Pudaklar we sargytçylar','Отраслевой охват','Sector coverage'),tri('Nebit-gaz, himiýa we döwlet pudaklarynyň satyn alyş talaplary: ENI, Dragon Oil, PETRONAS, Tatneft, Türkmenhimiýa we beýleki guramalar.','Тендерное направление работает с запросами нефтегазового, химического и государственного секторов: ENI, Dragon Oil, PETRONAS, Tatneft, Türkmenhimiýa и других организаций.','Tender services address enquiries in oil and gas, chemicals and the public sector: ENI, Dragon Oil, PETRONAS, Tatneft, Türkmenhimiýa and other organisations.')));
 cms.sections.push(section('tenders_form','tenders','requestForm',40,tri('Tender bölümine ýüz tutmak','Обращение тендерному отделу','Tender department enquiry'),tri('','',''),{department:'tenders'}));
 cms.sections.push(section('construction_hero','construction','pageHero',10,tri('Gurluşyk we inženerçilik işleri','Строительство и инженерные работы','Construction and civil engineering'),tri('Taslamadan desga tabşyrylýança toplumlaýyn işler.','Комплекс работ от проектно-сметной подготовки до передачи объекта заказчику.','Services from design and cost documentation to facility handover.'),{image:businessItems[1].image}));
 const construction=[
 ['Ýaşaýyş gurluşygy','Жилое строительство','Residential development','Ýaşaýyş jaýlary, hususy willalar, durkuny täzelemek we düýpli abatlaýyş.','Жилые дома и частные виллы, реконструкция, модернизация, капитальный ремонт и перепланировка.','Residential buildings and private villas, reconstruction, modernisation, capital repairs and interior replanning.'],
 ['Täjirçilik desgalary','Коммерческие объекты','Commercial facilities','Edara binalary, söwda we sergi merkezleri, myhmanhana we restoran desgalary.','Административные здания, торговые и выставочные помещения, объекты гостиничного и ресторанного назначения.','Office buildings, retail and exhibition spaces, hospitality facilities.'],
 ['Jemgyýetçilik infrastrukturasy','Общественная инфраструктура','Public infrastructure','Medeniýet, sport, bilim we saglygy goraýyş desgalary.','Культурные, спортивные, образовательные и медицинские объекты.','Cultural, sports, educational and healthcare facilities.'],
 ['Inženerçilik ulgamlary','Инженерная инфраструктура','Civil engineering','Turbageçirijiler, suw üpjünçiligi, gidrotehniki işler we abadanlaşdyryş.','Трубопроводы, инженерные сети, водоснабжение, гидротехнические работы, дорожное покрытие и благоустройство.','Pipelines, utilities, water supply, hydrotechnical works, paving and landscaping.'],
 ['Ýörite tehniki işler','Специальные технические работы','Specialised technical works','Gorag örtükleri, izolýasiýa, bezeg, howa çalşygy we elektrik işleri.','Изоляция и защитные покрытия, отделка, вентиляция, климатические системы и электромонтаж.','Insulation, protective coatings, finishing, ventilation, climate control and electrical works.'],
 ['Üpjinçilik we logistika','Снабжение и логистика','Supply management and logistics','Gurluşyk materiallaryny, enjamlary we ätiýaçlyk şaýlaryny üpjün etmek.','Подбор и поставка строительных материалов, оборудования и запасных частей, координация логистики.','Sourcing construction materials, equipment and spare parts, with logistics coordination.']
 ];
 cms.sections.push(section('construction_services','construction','cards',20,tri('Gurluşyk hyzmatlary','Строительные услуги','Construction services'),tri('','',''),{items:construction.map((r,i)=>({title:tri(...r.slice(0,3)),text:tri(...r.slice(3)),icon:'building',image:(cms.courses||[]).find(c=>c.id===['c09','c17','c10','c11','c18','c12'][i])?.image}))}));
 cms.sections.push(section('construction_form','construction','requestForm',30,tri('Gurluşyk boýunça ýüz tutmak','Заявка по строительству','Construction enquiry'),tri('','',''),{department:'construction'}));
 for(const id of ['enterprise','tenders','construction'])if(!cms.navigation.some(n=>n.href==='/'+id))cms.navigation.push({id,label:cms.pages.find(p=>p.id===id).title,href:'/'+id,order:id==='enterprise'?65:id==='tenders'?66:67,enabled:true});
 const sourceMap=new Map((cms.mediaLibrary||[]).map(x=>[x.path,x]));
 function supplyImageMeta(value){if(Array.isArray(value)){value.forEach(supplyImageMeta);return;}if(value&&typeof value==='object'){if(value.image){const asset=sourceMap.get(value.image);value.imageAlt=value.imageAlt||asset?.alt||value.title||tri('KÄMIRAN','Камиран','KÄMIRAN');value.imagePosition=value.imagePosition||asset?.objectPosition||'center';value.imageFit=value.imageFit||'cover';}Object.values(value).forEach(supplyImageMeta);}}
 supplyImageMeta(cms.sections);
 cms.businessRequests=cms.businessRequests||[];
 // Legacy enrolments are NOT automatically promoted: administrator confirmation is required.
 for(const u of cms.users||[])if(!Array.isArray(u.programmeAccess))u.programmeAccess=[];
 cms.contentRevision=Number(cms.contentRevision||0);cms.version='67.0.0';cms.schemaVersion=67;cms.enterpriseMigration={version:67,at:now()};
 return true;
}
function migrateFile(file){const cms=JSON.parse(fs.readFileSync(file,'utf8'));if(cms.enterpriseMigration?.version>=67)return cms;const backup=path.join(path.dirname(file),'backups');fs.mkdirSync(backup,{recursive:true});fs.copyFileSync(file,path.join(backup,'cms-before-v67-'+Date.now()+'.json'));migrate(cms);const tmp=file+'.v67.tmp';fs.writeFileSync(tmp,JSON.stringify(cms,null,2));fs.renameSync(tmp,file);return cms;}
module.exports={clone,tri,now,safeRoute,approvedIds,canMaterials,canMaterial,coursesFor,audienceOK,pageAllowed,fileAccess,filterPublic,validateCms,migrate,migrateFile};
