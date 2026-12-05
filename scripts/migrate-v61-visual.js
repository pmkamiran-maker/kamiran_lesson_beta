'use strict';
const fs=require('fs');
const path=require('path');
const files=['src/default-cms.json','runtime/cms.json'];
const courseFiles={
 c01:'c01-industrial-safety.jpg',c02:'c02-oil-gas-safety.jpg',c03:'c03-mining-safety.jpg',c04:'c04-boilers-pressure-equipment.jpg',c05:'c05-blasting-works.jpg',c06:'c06-hazardous-materials-storage.jpg',c07:'c07-dangerous-goods-vehicle-preparation.jpg',c08:'c08-lifting-rigging-safety.jpg',c09:'c09-construction-safety.jpg',c10:'c10-oil-gas-construction.jpg',c11:'c11-pipeline-transport.jpg',c12:'c12-road-dangerous-goods.jpg',c13:'c13-air-dangerous-goods.jpg',c14:'c14-rail-dangerous-goods.jpg',c15:'c15-marine-dangerous-goods.jpg',c16:'c16-river-dangerous-goods.jpg',c17:'c17-project-documentation.png',c18:'c18-technical-inspection.jpg'
};
const courseAlt={
 c01:{tm:'Senagat howpsuzlygy boýunça okuw geçýän hünärmenler',ru:'Обучение специалистов по промышленной безопасности',en:'Industrial safety training for specialists'},
 c02:{tm:'Nebit-gaz önümçilik desgasy',ru:'Нефтегазовый промышленный объект',en:'Oil and gas industrial facility'},
 c03:{tm:'Açyk magdan käninde ýörite tehnika',ru:'Спецтехника на открытом горном участке',en:'Heavy equipment at an open-pit mine'},
 c04:{tm:'Energetika we basyş astyndaky enjamlar',ru:'Энергетическое оборудование и установки под давлением',en:'Energy and pressure equipment'},
 c05:{tm:'Magdan käninde partladyş işlerine taýýarlyk',ru:'Подготовка к взрывным работам на горном объекте',en:'Preparation for blasting operations at a mine'},
 c06:{tm:'Howply maddalaryň howpsuz saklanyşy',ru:'Безопасное хранение опасных веществ',en:'Safe storage of hazardous substances'},
 c07:{tm:'Howply ýükleri daşamak üçin ulag taýýarlygy',ru:'Подготовка транспорта к перевозке опасных грузов',en:'Vehicle preparation for dangerous goods transport'},
 c08:{tm:'Galdyryjy enjamlar bilen howpsuz iş',ru:'Безопасная работа с грузоподъёмным оборудованием',en:'Safe operation of lifting equipment'},
 c09:{tm:'Senagat gurluşyk meýdançasy',ru:'Промышленная строительная площадка',en:'Industrial construction site'},
 c10:{tm:'Nebit-gaz desgalarynyň gurluşygy',ru:'Строительство нефтегазовых объектов',en:'Construction of oil and gas facilities'},
 c11:{tm:'Magistral turbageçiriji ulgamy',ru:'Магистральная трубопроводная система',en:'Main pipeline system'},
 c12:{tm:'Awtomobil arkaly howply ýük daşamalary',ru:'Автомобильная перевозка опасных грузов',en:'Road transport of dangerous goods'},
 c13:{tm:'Howa ulagynda howply ýükleri daşamak',ru:'Перевозка опасных грузов воздушным транспортом',en:'Air transport of dangerous goods'},
 c14:{tm:'Demir ýol arkaly howply ýük daşamalary',ru:'Железнодорожная перевозка опасных грузов',en:'Rail transport of dangerous goods'},
 c15:{tm:'Deňiz ulagynda howply ýük daşamalary',ru:'Морская перевозка опасных грузов',en:'Maritime transport of dangerous goods'},
 c16:{tm:'Derýa ulagynda howply ýük daşamalary',ru:'Перевозка опасных грузов внутренним водным транспортом',en:'Inland waterway transport of dangerous goods'},
 c17:{tm:'Senagat taslama resminamalary',ru:'Разработка промышленной проектной документации',en:'Industrial project documentation'},
 c18:{tm:'Tehniki gözegçilik we enjam barlagy',ru:'Техническое освидетельствование и инспекция оборудования',en:'Technical examination and equipment inspection'}
};
const categoryCfg={
 oilgas:{icon:'/img/icons/oil-gas.svg',image:'/img/categories/oil-gas.jpg',alt:{tm:'Nebit-gaz önümçilik desgalary',ru:'Нефтегазовые промышленные объекты',en:'Oil and gas industrial facilities'}},
 mining:{icon:'/img/icons/mining.svg',image:'/img/categories/mining.jpg',alt:{tm:'Magdan gazyp alyş işleri',ru:'Горнодобывающие работы',en:'Mining operations'}},
 energy_construction:{icon:'/img/icons/energy-construction.svg',image:'/img/categories/energy-construction.jpg',alt:{tm:'Energetika we senagat gurluşygy',ru:'Энергетика и промышленное строительство',en:'Energy and industrial construction'}},
 transport:{icon:'/img/icons/transport.svg',image:'/img/categories/transport.jpg',alt:{tm:'Howply ýükleriň ulag arkaly daşalyşy',ru:'Транспортировка опасных грузов',en:'Dangerous goods transportation'}},
 general:{icon:'/img/icons/general-safety.svg',image:'/img/categories/general-safety.jpg',alt:{tm:'Senagat howpsuzlygy boýunça umumy okuw',ru:'Общее обучение по промышленной безопасности',en:'General industrial safety training'}}
};
const sectionImages={
 home_hero:['/img/hero/home-industrial-training.jpg',{tm:'KÄMIRAN okuw merkezinde senagat howpsuzlygy boýunça okuw',ru:'Обучение по промышленной безопасности в центре KÄMIRAN',en:'Industrial safety training at KÄMIRAN'}],
 home_corporate:['/img/company-v61/industrial-training.jpg',{tm:'Korporatiw topar üçin önümçilik okuw',ru:'Производственное обучение корпоративной группы',en:'Industrial training for a corporate group'}],
 catalog_hero:['/img/hero/catalog-programmes.jpg',{tm:'Senagat okuw maksatnamalary',ru:'Программы промышленного обучения',en:'Industrial training programmes'}],
 materials_hero:['/img/hero/materials-library.jpg',{tm:'Okuw resminamalary we materiallar',ru:'Учебные документы и материалы',en:'Training documents and materials'}],
 tests_hero:['/img/hero/knowledge-tests.jpg',{tm:'Hünärmenleriň bilimini barlamak',ru:'Проверка знаний специалистов',en:'Professional knowledge assessment'}],
 certificates_hero:['/img/hero/certificates.jpg',{tm:'Okuwy tamamlamak barada şahadatnama',ru:'Сертификат о прохождении обучения',en:'Training completion certificate'}],
 company_hero:['/img/hero/company.jpg',{tm:'KÄMIRAN hünärmenler topary',ru:'Команда специалистов KÄMIRAN',en:'KÄMIRAN specialist team'}],
 news_hero:['/img/hero/news.jpg',{tm:'Senagat howpsuzlygy we önümçilik täzelikleri',ru:'Новости промышленной безопасности и производства',en:'Industrial safety and production news'}],
 contacts_hero:['/img/hero/contacts.jpg',{tm:'KÄMIRAN bilen habarlaşmak',ru:'Связаться с учебным центром KÄMIRAN',en:'Contact KÄMIRAN Training Center'}]
};
const newsImages=['/img/news/industry-40.jpg','/img/news/construction-safety.jpg','/img/news/hse-management.jpg','/img/news/dangerous-goods.jpg','/img/news/corporate-training.jpg','/img/news/knowledge-assessment.jpg'];
const materialByCategory={general:'/img/materials/material-general.jpg',oilgas:'/img/materials/material-oilgas.jpg',mining:'/img/materials/material-mining.jpg',energy_construction:'/img/materials/material-energy.jpg',transport:'/img/materials/material-transport.jpg'};
const iconUpgrade={shield:'/img/icons/shield.svg',building:'/img/icons/building.svg',file:'/img/icons/document.svg',book:'/img/icons/materials.svg',check:'/img/icons/tests.svg',award:'/img/icons/certificates.svg'};
function langValue(v,l){return v&&typeof v==='object'&&!Array.isArray(v)?String(v[l]||v.tm||v.ru||v.en||''):String(v||'');}
for(const file of files){
  const cms=JSON.parse(fs.readFileSync(file,'utf8'));
  cms.version='v61-visual-premium-cms';
  cms.schemaVersion=61;
  cms.release={version:'61.0.0',name:'Visual Premium CMS',builtAt:'2026-09-14T05:00:00Z',sourceVersion:'60.0.0'};
  cms.theme={...cms.theme,primary:'#006D77',primaryDark:'#003F46',primaryDeep:'#002F35',primarySoft:'#E6F5F5',accent:'#FF9F68',accentDark:'#E97B3C',accentSoft:'#FFF0E7',white:'#FFFFFF',ink:'#0B3338',text:'#173D42',muted:'#627A7D',bg:'#F7FBFB',surface:'#FFFFFF',surfaceAlt:'#EFF8F8',border:'#D5E7E8',shadow:'0 20px 55px rgba(0,77,84,.12)',shadowLg:'0 30px 90px rgba(0,48,54,.20)',radius:24};
  cms.settings={...cms.settings,
    visualVersion:'v61',
    headerCta:{tm:'Arza bermek',ru:'Оставить заявку',en:'Request training'},
    heroKicker:{tm:'SENAGAT HOWPSUZLYGY · HSE · ZÄHMETI GORAMAK',ru:'ПРОМЫШЛЕННАЯ БЕЗОПАСНОСТЬ · HSE · ОХРАНА ТРУДА',en:'INDUSTRIAL SAFETY · HSE · OCCUPATIONAL SAFETY'},
    trustNote:{tm:'18 maksatnama · TM / RU / EN · korporatiw we göçme okuw',ru:'18 программ · TM / RU / EN · корпоративное и выездное обучение',en:'18 programmes · TM / RU / EN · corporate and onsite delivery'},
    stats:[
      {value:'18',label:{tm:'okuw maksatnamasy',ru:'учебных программ',en:'training programmes'}},
      {value:'240+',label:{tm:'okuw materialy',ru:'учебных материалов',en:'training materials'}},
      {value:'122',label:{tm:'bilim barlagy',ru:'теста проверки знаний',en:'knowledge tests'}},
      {value:'3',label:{tm:'okuw dili',ru:'языка обучения',en:'training languages'}}
    ],
    certificateIntro:{tm:'Şahadatnamanyň hakykylygyny belgisi ýa-da QR maglumatlary boýunça barlaň.',ru:'Проверьте подлинность сертификата по номеру или данным QR-кода.',en:'Verify certificate authenticity by number or QR data.'},
    certificateSteps:[
      {title:{tm:'Belgini giriziň',ru:'Введите номер',en:'Enter the number'},text:{tm:'Şahadatnamadaky belgini ýazyň.',ru:'Укажите номер с сертификата.',en:'Use the number printed on the certificate.'}},
      {title:{tm:'Maglumatlary deňeşdiriň',ru:'Сверьте данные',en:'Match the details'},text:{tm:'Diňleýjiniň we maksatnamanyň maglumatlaryny deňeşdiriň.',ru:'Сверьте слушателя, программу и дату.',en:'Check the learner, programme and issue date.'}},
      {title:{tm:'Tassyklamany alyň',ru:'Получите подтверждение',en:'Receive confirmation'},text:{tm:'Ulgam ýagdaýy we maglumatlary görkezýär.',ru:'Система покажет статус и реквизиты.',en:'The system returns status and details.'}}
    ]
  };
  for(const [id,arr] of Object.entries(sectionImages)){
    const s=(cms.sections||[]).find(x=>x.id===id); if(!s) continue;
    s.image=arr[0]; s.imageAlt=arr[1]; s.imagePosition='center'; s.imageFit='cover'; s.imageSource='archive://kamiran-v60'; s.imageUsage='section';
  }
  const hero=(cms.sections||[]).find(x=>x.id==='home_hero');
  if(hero){hero.eyebrow=cms.settings.heroKicker;hero.badges=[
    {value:'18',label:{tm:'maksatnama',ru:'программ',en:'programmes'},icon:'/img/icons/book.svg'},
    {value:'TM / RU / EN',label:{tm:'okuw dilleri',ru:'языки обучения',en:'training languages'},icon:'/img/icons/language.svg'},
    {value:'HSE',label:{tm:'önümçilik standartlary',ru:'производственные стандарты',en:'industrial standards'},icon:'/img/icons/shield.svg'}
  ];}
  for(const s of (cms.sections||[])){
    if(Array.isArray(s.items)) for(const item of s.items) if(iconUpgrade[item.icon]) item.icon=iconUpgrade[item.icon];
  }
  for(const cat of (cms.categories||[])){
    const cfg=categoryCfg[cat.id]; if(!cfg) continue;
    Object.assign(cat,{icon:cfg.icon,image:cfg.image,imageAlt:cfg.alt,imagePosition:'center',imageFit:'cover',imageSource:'archive://kamiran-v60',imageUsage:'category'});
  }
  for(const course of (cms.courses||[])){
    const fileName=courseFiles[course.id]; if(!fileName) continue;
    course.image=`/img/courses/${fileName}`;
    course.imageAlt=courseAlt[course.id];
    course.imagePosition='center'; course.imageFit='cover'; course.imageSource='archive://kamiran-v60'; course.imageUsage='course-cover';
    course.languages=['tm','ru','en'];
    course.popular=['c01','c02','c03','c08','c09','c12'].includes(course.id);
  }
  for(let i=0;i<(cms.materials||[]).length;i++){
    const m=cms.materials[i]; let image=materialByCategory[m.category]||'/img/materials/material-general.jpg';
    const title=(langValue(m.title,'ru')+' '+langValue(m.title,'en')+' '+langValue(m.title,'tm')).toLowerCase();
    if(/öşüşiň|развит|selected works|saýlanan eser/.test(title)) image='/img/materials/material-reference.jpg';
    else if(String(m.format).toUpperCase()==='HTML' && i%3===0) image='/img/materials/material-html.jpg';
    else if(String(m.format).toUpperCase()==='PDF' && i%7===0) image='/img/materials/material-pdf.jpg';
    m.image=image;
    m.imageAlt={tm:`${m.courseCode||''} okuw materialy`,ru:`Учебный материал ${m.courseCode||''}`.trim(),en:`Training material ${m.courseCode||''}`.trim()};
    m.imagePosition='center';m.imageFit='cover';m.imageSource='archive://kamiran-v60';m.imageUsage='material-card';
  }
  for(let i=0;i<(cms.news||[]).length;i++){
    const n=cms.news[i];n.image=newsImages[i%newsImages.length];n.imageAlt={tm:langValue(n.title,'tm'),ru:langValue(n.title,'ru'),en:langValue(n.title,'en')};n.imagePosition='center';n.imageFit='cover';n.imageSource='archive://kamiran-v60';n.imageUsage='news-card';n.enabled=n.enabled!==false;
  }
  cms.mediaLibrary=JSON.parse(fs.readFileSync('public/img/asset-sources.json','utf8')).map((a,i)=>({...a,id:`asset-${String(i+1).padStart(3,'0')}`,alt:{tm:'KÄMIRAN wizual materialy',ru:'Визуальный материал KÄMIRAN',en:'KÄMIRAN visual asset'},objectPosition:'center',cropMode:'cover',enabled:true}));
  cms.assetSourcesPath='/img/asset-sources.json';
  cms.auditLog=Array.isArray(cms.auditLog)?cms.auditLog:[];
  cms.auditLog.unshift({at:'2026-09-14T05:00:00Z',action:'visual_migration_v61',actor:'system',summary:'Premium visual redesign: localized media library, 18 unique course covers, SVG category icons and CMS media metadata.'});
  fs.writeFileSync(file,JSON.stringify(cms,null,2)+'\n');
  console.log('Updated',file,{courses:cms.courses.length,materials:cms.materials.length,tests:cms.tests.length,media:cms.mediaLibrary.length});
}
