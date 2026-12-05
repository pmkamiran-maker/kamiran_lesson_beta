'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const CMS_FILES = [
  path.join(ROOT, 'src', 'default-cms.json'),
  path.join(ROOT, 'runtime', 'cms.json')
];
const ASSET_FILE = path.join(PUBLIC, 'img', 'asset-sources.json');

const ensureDir = file => fs.mkdirSync(path.dirname(file), { recursive: true });
const write = (file, data) => { ensureDir(file); fs.writeFileSync(file, data); };
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const writeJson = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[ch]));
const hashInt = value => parseInt(crypto.createHash('sha256').update(String(value)).digest('hex').slice(0, 8), 16);

const palette = [
  ['#003F46','#006D77','#FF9F68','#EAF7F7'],
  ['#00545C','#007C86','#FFC09B','#F7FCFC'],
  ['#0B4A50','#006D77','#FF8D4B','#DDF2F3'],
  ['#00343A','#005F68','#FFAA78','#EEF9F9'],
  ['#004950','#00737D','#F28B50','#E7F6F7'],
  ['#123F45','#00616A','#FFA36D','#F4FBFB']
];

function frame({id, scene, width=1600, height=900, variant=0, code='', mood='dark'}) {
  const [deep, petrol, apricot, soft] = palette[variant % palette.length];
  const seed = hashInt(id);
  const gx = 110 + (seed % 210);
  const gy = 80 + ((seed >>> 4) % 170);
  const gx2 = width - 180 - ((seed >>> 8) % 250);
  const gy2 = height - 150 - ((seed >>> 12) % 180);
  const angle = 118 + (seed % 28);
  const light = mood === 'light';
  const bgA = light ? '#F7FCFC' : deep;
  const bgB = light ? '#EAF7F7' : petrol;
  const line = light ? '#006D77' : '#FFFFFF';
  const low = light ? '#CFE6E8' : 'rgba(255,255,255,.15)';
  const text = light ? '#003F46' : '#FFFFFF';
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title-${esc(id)} desc-${esc(id)}">
  <title id="title-${esc(id)}">KÄMIRAN industrial training visual</title>
  <desc id="desc-${esc(id)}">Original industrial safety vector illustration for the KÄMIRAN training platform.</desc>
  <defs>
    <linearGradient id="bg-${esc(id)}" x1="0" y1="0" x2="1" y2="1" gradientTransform="rotate(${angle} .5 .5)">
      <stop offset="0" stop-color="${bgA}"/><stop offset="1" stop-color="${bgB}"/>
    </linearGradient>
    <radialGradient id="glow-${esc(id)}" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${apricot}" stop-opacity=".45"/><stop offset="1" stop-color="${apricot}" stop-opacity="0"/></radialGradient>
    <pattern id="grid-${esc(id)}" width="72" height="72" patternUnits="userSpaceOnUse"><path d="M72 0H0V72" fill="none" stroke="${low}" stroke-width="1"/></pattern>
    <filter id="shadow-${esc(id)}" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="22" stdDeviation="22" flood-color="#001E22" flood-opacity=".24"/></filter>
  </defs>
  <rect width="${width}" height="${height}" rx="0" fill="url(#bg-${esc(id)})"/>
  <rect width="${width}" height="${height}" fill="url(#grid-${esc(id)})" opacity=".65"/>
  <circle cx="${gx}" cy="${gy}" r="290" fill="url(#glow-${esc(id)})"/>
  <circle cx="${gx2}" cy="${gy2}" r="240" fill="none" stroke="${apricot}" stroke-opacity=".28" stroke-width="3"/>
  <circle cx="${gx2}" cy="${gy2}" r="170" fill="none" stroke="${line}" stroke-opacity=".12" stroke-width="34"/>
  <path d="M-80 ${height-120} C ${width*.22} ${height-310}, ${width*.5} ${height+50}, ${width+90} ${height-250}" fill="none" stroke="${apricot}" stroke-opacity=".18" stroke-width="130"/>
  <g filter="url(#shadow-${esc(id)})">${scene({line,apricot,soft,deep,petrol,variant})}</g>
  <g opacity=".88"><rect x="72" y="${height-128}" width="240" height="54" rx="27" fill="${light ? '#FFFFFF' : 'rgba(255,255,255,.12)'}" stroke="${light ? '#CFE6E8' : 'rgba(255,255,255,.22)'}"/><circle cx="112" cy="${height-101}" r="9" fill="${apricot}"/><text x="138" y="${height-88}" fill="${text}" font-family="Arial, sans-serif" font-weight="700" font-size="28" letter-spacing="3">${esc(code || 'KÄMIRAN')}</text></g>
</svg>`;
}

const gOpen = (line) => `<g stroke="${line}" fill="none" stroke-width="16" stroke-linecap="round" stroke-linejoin="round">`;
function sceneGeneral({line,apricot}) { return `${gOpen(line)}<path d="M830 250c-105 20-185 104-185 210v120c0 102 90 170 190 207 101-37 190-105 190-207V460c0-106-80-190-185-210Z" fill="${line}" fill-opacity=".08"/><path d="m760 495 58 58 112-132" stroke="${apricot}" stroke-width="24"/><path d="M505 548h112M530 548c0-128 87-232 196-232M525 548h207"/><path d="M504 546v62h238v-62"/></g>`; }
function sceneOil({line,apricot}) { return `${gOpen(line)}<path d="M550 665V340h150v325M740 665V230h115v435M900 665V390h135v275"/><path d="M500 665h610M625 340v-92h72M794 230v-82h60M967 390v-88h66"/><path d="M700 510h200M855 460h112M560 432h112"/><circle cx="797" cy="148" r="24" fill="${apricot}" stroke="none"/><path d="M1080 665v-180h105v180M1080 525h105"/></g>`; }
function sceneMine({line,apricot}) { return `${gOpen(line)}<path d="M450 650 660 310h445l170 340Z" fill="${line}" fill-opacity=".06"/><path d="m550 590 150-245 122 210 108-164 162 199"/><path d="M682 620h360"/><path d="M650 500h220l92 68h126v70H650Z" fill="${line}" fill-opacity=".10"/><circle cx="745" cy="646" r="60"/><circle cx="1005" cy="646" r="60"/><path d="M790 480v-86l143-69 92 34" stroke="${apricot}" stroke-width="22"/></g>`; }
function sceneBoiler({line,apricot}) { return `${gOpen(line)}<rect x="610" y="220" width="420" height="470" rx="120" fill="${line}" fill-opacity=".07"/><path d="M690 690v70M950 690v70M610 440h-118v155h118M1030 360h132v178h-132"/><circle cx="820" cy="375" r="84"/><path d="m820 375 48-38" stroke="${apricot}" stroke-width="22"/><path d="M700 560h240M730 630h180"/></g>`; }
function sceneBlast({line,apricot}) { return `${gOpen(line)}<path d="M410 690h780l-95-164-120 62-110-180-140 143-108-89-207 228Z" fill="${line}" fill-opacity=".07"/><path d="m798 170 26 118 98-70-56 105 120 3-112 46 91 78-115-35 25 119-64-101-63 101 24-119-114 35 90-78-112-46 121-3-57-105 99 70 25-118Z" fill="${apricot}" fill-opacity=".82" stroke="none"/><path d="M390 690h820"/></g>`; }
function sceneWarehouse({line,apricot}) { return `${gOpen(line)}<path d="M500 390 805 205l305 185v330H500Z" fill="${line}" fill-opacity=".06"/><path d="M500 390h610M805 205v515M565 470h170v150H565Zm310 0h170v150H875Z"/><rect x="690" y="565" width="230" height="155" rx="12"/><path d="m805 590 68 106H737Z" fill="${apricot}" fill-opacity=".75" stroke="none"/><path d="M805 626v30M805 677h1"/></g>`; }
function sceneTruckChecklist({line,apricot}) { return `${gOpen(line)}<path d="M420 550h520v170H420Z" fill="${line}" fill-opacity=".06"/><path d="M940 600h180l95 120H940Z"/><circle cx="570" cy="730" r="65"/><circle cx="1050" cy="730" r="65"/><path d="M500 610h180M720 610h140"/><rect x="915" y="230" width="270" height="260" rx="30"/><path d="m975 320 28 28 58-70M975 405h130" stroke="${apricot}" stroke-width="20"/></g>`; }
function sceneCrane({line,apricot}) { return `${gOpen(line)}<path d="M590 730V245h105v485M642 245h470M800 245 642 360M1040 245v285"/><path d="M995 530h90v90h-90Z" fill="${apricot}" fill-opacity=".70"/><path d="M520 730h300M540 665h205"/><path d="M830 730h320v-170H830Z" fill="${line}" fill-opacity=".06"/></g>`; }
function sceneConstruction({line,apricot}) { return `${gOpen(line)}<path d="M520 720V290h500v430M520 415h500M520 540h500M645 290v430M770 290v430M895 290v430"/><path d="M430 720h700"/><path d="M1080 720V230h90M1080 285h-160"/><circle cx="985" cy="285" r="18" fill="${apricot}" stroke="none"/></g>`; }
function scenePipeline({line,apricot}) { return `${gOpen(line)}<path d="M410 615h260v-150h280v150h270"/><path d="M410 565h210M1000 565h220" stroke="${apricot}" stroke-width="22"/><circle cx="810" cy="465" r="88"/><path d="M810 377v176M722 465h176"/><path d="M500 615v95M1125 615v95"/></g>`; }
function sceneTanker({line,apricot}) { return `${gOpen(line)}<path d="M445 500h600a120 120 0 0 1 120 120v80H445Z" fill="${line}" fill-opacity=".06"/><path d="M1045 560h120l90 140h-210Z"/><circle cx="610" cy="720" r="63"/><circle cx="1090" cy="720" r="63"/><path d="M560 500a140 140 0 0 0 0 200M930 500a140 140 0 0 1 0 200"/><path d="m790 555 70 70-70 70-70-70Z" fill="${apricot}" fill-opacity=".75"/></g>`; }
function scenePlane({line,apricot}) { return `${gOpen(line)}<path d="m360 520 480-112 285-190 60 24-201 236 238 115-34 48-320-78-215 120-53-18 116-170-356 73Z" fill="${line}" fill-opacity=".08"/><path d="M925 665h310v105H925Z"/><path d="M970 665v105M1075 665v105M1180 665v105" stroke="${apricot}"/></g>`; }
function sceneRail({line,apricot}) { return `${gOpen(line)}<path d="M400 620h800M440 720h720M500 620l-60 100M650 620l-40 100M800 620v100M950 620l40 100M1100 620l60 100"/><rect x="490" y="340" width="330" height="250" rx="105" fill="${line}" fill-opacity=".06"/><rect x="840" y="340" width="330" height="250" rx="105" fill="${line}" fill-opacity=".06"/><circle cx="590" cy="615" r="55"/><circle cx="730" cy="615" r="55"/><circle cx="940" cy="615" r="55"/><circle cx="1080" cy="615" r="55"/><path d="M655 340v250M1005 340v250" stroke="${apricot}"/></g>`; }
function sceneShip({line,apricot}) { return `${gOpen(line)}<path d="M380 610h840l-120 170H520Z" fill="${line}" fill-opacity=".07"/><path d="M550 610V390h430v220M650 390V280h230v110"/><rect x="565" y="445" width="125" height="90" fill="${apricot}" fill-opacity=".55"/><rect x="705" y="445" width="125" height="90"/><rect x="845" y="445" width="125" height="90"/><path d="M340 805c110-55 220 55 330 0s220 55 330 0 220 55 330 0"/></g>`; }
function sceneBarge({line,apricot}) { return `${gOpen(line)}<path d="M390 585h830l-125 150H520Z" fill="${line}" fill-opacity=".07"/><path d="M520 585V425h560v160M600 425v160M760 425v160M920 425v160"/><path d="M355 790c100-52 200 52 300 0s200 52 300 0 200 52 300 0"/><circle cx="1100" cy="315" r="74" fill="${apricot}" fill-opacity=".55" stroke="none"/></g>`; }
function sceneDocs({line,apricot}) { return `${gOpen(line)}<path d="M500 270h500v490H500Z" fill="${line}" fill-opacity=".06"/><path d="M580 390h340M580 480h340M580 570h220"/><path d="M950 270v130h-130"/><path d="M1100 340 760 680M1080 320l80 80M735 705l-90 35 35-90" stroke="${apricot}" stroke-width="22"/><circle cx="570" cy="335" r="28" fill="${apricot}" stroke="none"/></g>`; }
function sceneInspection({line,apricot}) { return `${gOpen(line)}<circle cx="600" cy="310" r="82"/><path d="M470 690v-155c0-100 60-170 130-170s130 70 130 170v155"/><rect x="770" y="265" width="370" height="440" rx="34" fill="${line}" fill-opacity=".06"/><path d="m835 390 35 35 70-88M835 520h230M835 610h180" stroke="${apricot}" stroke-width="21"/><circle cx="1030" cy="350" r="52"/><path d="m1030 350 30-24"/></g>`; }
function sceneCorporate({line,apricot}) { return `${gOpen(line)}<circle cx="560" cy="350" r="70"/><circle cx="800" cy="310" r="85"/><circle cx="1040" cy="350" r="70"/><path d="M430 680v-90c0-100 55-165 130-165s130 65 130 165v90M650 680v-120c0-110 65-180 150-180s150 70 150 180v120M910 680v-90c0-100 55-165 130-165s130 65 130 165v90"/><path d="M450 730h700" stroke="${apricot}" stroke-width="24"/></g>`; }
function sceneResources({line,apricot}) { return `${gOpen(line)}<rect x="480" y="260" width="420" height="480" rx="35" fill="${line}" fill-opacity=".07"/><path d="M560 380h260M560 475h260M560 570h190"/><rect x="850" y="350" width="300" height="300" rx="35"/><path d="m925 500 55 55 100-120" stroke="${apricot}" stroke-width="24"/><path d="M610 260v-55h160v55"/></g>`; }
function sceneCertificate({line,apricot}) { return `${gOpen(line)}<rect x="440" y="230" width="720" height="500" rx="24" fill="${line}" fill-opacity=".08"/><rect x="485" y="275" width="630" height="410" rx="10" stroke="${apricot}" stroke-width="10"/><path d="M600 410h400M650 505h300M700 585h200"/><circle cx="1030" cy="595" r="78" fill="${apricot}" fill-opacity=".18"/><path d="m990 595 28 28 58-70" stroke="${apricot}" stroke-width="22"/></g>`; }
function sceneNewsDigital({line,apricot}) { return `${gOpen(line)}<path d="M490 690V360h150v330M700 690V250h125v440M885 690V420h150v270"/><path d="M460 690h650"/><circle cx="475" cy="260" r="28" fill="${apricot}" stroke="none"/><circle cx="650" cy="190" r="28" fill="${apricot}" stroke="none"/><circle cx="845" cy="260" r="28" fill="${apricot}" stroke="none"/><circle cx="1080" cy="250" r="28" fill="${apricot}" stroke="none"/><path d="M475 260 650 190l195 70 235-10" stroke="${apricot}" stroke-width="12"/></g>`; }
function sceneEnvironment({line,apricot}) { return `${gOpen(line)}<path d="M660 700c-45-200 55-390 260-485 45 225-80 400-260 485Z" fill="${line}" fill-opacity=".08"/><path d="M695 650c75-155 135-245 225-350" stroke="${apricot}" stroke-width="22"/><path d="M440 700h730M500 570h180M920 570h190"/><path d="M470 570V380h160v190M960 570V330h120v240"/></g>`; }
function sceneFertilizer({line,apricot}) { return `${gOpen(line)}<ellipse cx="650" cy="370" rx="170" ry="65"/><path d="M480 370v260c0 40 76 72 170 72s170-32 170-72V370" fill="${line}" fill-opacity=".06"/><ellipse cx="990" cy="420" rx="145" ry="55"/><path d="M845 420v230c0 35 65 63 145 63s145-28 145-63V420"/><path d="M765 245c0 65-50 110-110 110s-110-45-110-110c0-60 110-165 110-165s110 105 110 165Z" fill="${apricot}" fill-opacity=".55" stroke="none"/></g>`; }
function sceneWater({line,apricot}) { return `${gOpen(line)}<path d="M470 700V390h160v310M685 700V270h125v430M865 700V450h150v250"/><path d="M410 700h680M1015 590h190v110h-190"/><path d="M1035 270c0 85-65 145-145 145s-145-60-145-145c0-78 145-220 145-220s145 142 145 220Z" fill="${apricot}" fill-opacity=".48" stroke="none"/></g>`; }

const courseScenes = {
  c01: sceneGeneral, c02: sceneOil, c03: sceneMine, c04: sceneBoiler, c05: sceneBlast, c06: sceneWarehouse,
  c07: sceneTruckChecklist, c08: sceneCrane, c09: sceneConstruction, c10: sceneConstruction,
  c11: scenePipeline, c12: sceneTanker, c13: scenePlane, c14: sceneRail, c15: sceneShip,
  c16: sceneBarge, c17: sceneDocs, c18: sceneInspection
};

const createdSources = [];
function addGenerated(publicPath, usage, alt, svg) {
  write(path.join(PUBLIC, publicPath.replace(/^\//,'')), svg);
  createdSources.push({
    path: publicPath,
    sourceUrl: 'project://kamiran-v62/original-svg',
    author: 'KÄMIRAN design system',
    license: 'Original project asset; owned by KÄMIRAN',
    usage,
    alt: alt || {tm:'KÄMIRAN wizual materialy',ru:'Визуальный материал KÄMIRAN',en:'KÄMIRAN visual asset'}
  });
}

const homeAssets = [
  ['why-industrial.svg', sceneGeneral, 'Why KÄMIRAN — industrial focus'],
  ['why-corporate.svg', sceneCorporate, 'Why KÄMIRAN — corporate format'],
  ['why-learning.svg', sceneResources, 'Why KÄMIRAN — materials and tests'],
  ['resource-materials.svg', sceneDocs, 'Home resource — materials'],
  ['resource-tests.svg', sceneResources, 'Home resource — tests'],
  ['resource-certificates.svg', sceneCertificate, 'Home resource — certificates']
];
homeAssets.forEach(([name,scene,usage],i)=>addGenerated(`/img/home-v62/${name}`,usage,null,frame({id:`home-${name}`,scene,variant:i,code:'KÄMIRAN',mood:i>=3?'light':'dark'})));

addGenerated('/img/hero-v62/catalog.svg','Programme catalogue page hero',null,frame({id:'hero-catalog',scene:sceneResources,width:1920,height:1080,variant:5,code:'18 · KÄMIRAN',mood:'dark'}));
addGenerated('/img/hero-v62/company.svg','Company page hero',null,frame({id:'hero-company',scene:sceneCorporate,width:1920,height:1080,variant:3,code:'KÄMIRAN',mood:'dark'}));
addGenerated('/img/hero-v62/materials-library.svg','Materials page hero',null,frame({id:'hero-materials',scene:sceneResources,width:1920,height:1080,variant:1,code:'KÄMIRAN',mood:'dark'}));
addGenerated('/img/hero-v62/news.svg','News page hero',null,frame({id:'hero-news',scene:sceneNewsDigital,width:1920,height:1080,variant:2,code:'KÄMIRAN',mood:'dark'}));
addGenerated('/img/hero-v62/certificates.svg','Certificates page hero',null,frame({id:'hero-certificates',scene:sceneCertificate,width:1920,height:1080,variant:4,code:'KÄMIRAN',mood:'dark'}));

const categoryAssets = [
  ['oilgas','oil-gas.svg',sceneOil,'Oil and gas learning direction'],
  ['mining','mining.svg',sceneMine,'Mining learning direction'],
  ['energy_construction','energy-construction.svg',sceneConstruction,'Energy and construction learning direction'],
  ['transport','transport.svg',sceneTruckChecklist,'Dangerous goods transport learning direction'],
  ['general','general-safety.svg',sceneGeneral,'General industrial safety learning direction']
];
categoryAssets.forEach(([id,name,scene,usage],i)=>addGenerated(`/img/categories-v62/${name}`,usage,null,frame({id:`category-${id}`,scene,variant:(i+1)%palette.length,code:'KÄMIRAN',mood:i===4?'light':'dark'})));

const newsSceneMap = [sceneNewsDigital, sceneCorporate, sceneEnvironment, sceneFertilizer, sceneConstruction, sceneWater];

for (const cmsFile of CMS_FILES) {
  const cms = readJson(cmsFile);
  cms.version = '62.0.0';
  cms.schemaVersion = Math.max(Number(cms.schemaVersion || 0), 62);
  cms.theme = {
    ...(cms.theme || {}),
    primary:'#006D77', primaryDark:'#00545C', primaryDeep:'#003F46', primarySoft:'#EAF7F7',
    accent:'#FF9F68', accentDark:'#E87535', accentSoft:'#FFF0E7',
    bg:'#F7FCFC', surface:'#FFFFFF', surfaceAlt:'#EAF7F7', border:'#CFE6E8',
    text:'#143F45', ink:'#003F46', muted:'#45676B',
    shadow:'0 20px 55px rgba(0,84,92,.13)', shadowLg:'0 34px 90px rgba(0,63,70,.22)', radius:24
  };
  cms.settings = {...(cms.settings||{}), visualVersion:'v62-final-polish', headerMode:'sticky-unified', defaultLanguage:'tm'};

  const sectionById = id => (cms.sections || []).find(s => s.id === id);
  const advantages = sectionById('home_advantages');
  if (advantages?.items?.length >= 3) {
    const imgs = ['/img/home-v62/why-industrial.svg','/img/home-v62/why-corporate.svg','/img/home-v62/why-learning.svg'];
    advantages.items.forEach((item,i)=>{
      item.image = imgs[i]; item.imagePosition='center'; item.imageFit='cover';
      item.imageAlt = {
        tm: `${item.title?.tm || 'KÄMIRAN'} boýunça tematiki illýustrasiýa`,
        ru: `Тематическая иллюстрация: ${item.title?.ru || 'KÄMIRAN'}`,
        en: `Thematic illustration: ${item.title?.en || 'KÄMIRAN'}`
      };
      item.accent = ['petrol','apricot','deep'][i];
    });
  }
  const categoryImageMap = {
    oilgas:'/img/categories-v62/oil-gas.svg',
    mining:'/img/categories-v62/mining.svg',
    energy_construction:'/img/categories-v62/energy-construction.svg',
    transport:'/img/categories-v62/transport.svg',
    general:'/img/categories-v62/general-safety.svg'
  };
  (cms.categories || []).forEach(category=>{
    const image=categoryImageMap[category.id];
    if(!image) return;
    category.image=image;
    category.imagePosition='center';
    category.imageFit='cover';
    category.imageAlt={
      tm:`${category.title?.tm || 'Okuw ugry'} boýunça KÄMIRAN illýustrasiýasy`,
      ru:`Иллюстрация KÄMIRAN для направления «${category.title?.ru || category.title?.tm || 'Обучение'}»`,
      en:`KÄMIRAN illustration for “${category.title?.en || category.title?.tm || 'Training'}” direction`
    };
  });

  const resources = sectionById('home_resources');
  if (resources?.items?.length >= 3) {
    const imgs = ['/img/home-v62/resource-materials.svg','/img/home-v62/resource-tests.svg','/img/home-v62/resource-certificates.svg'];
    resources.items.forEach((item,i)=>{
      item.image = imgs[i]; item.imagePosition='center'; item.imageFit='cover';
      item.imageAlt = {
        tm: `${item.title?.tm || 'KÄMIRAN'} üçin wizual`,
        ru: `Визуал раздела «${item.title?.ru || 'KÄMIRAN'}»`,
        en: `${item.title?.en || 'KÄMIRAN'} visual`
      };
      item.accent = ['petrol','apricot','deep'][i];
    });
  }
  const heroMap = {
    catalog:'/img/hero-v62/catalog.svg',
    company:'/img/hero-v62/company.svg',
    materials:'/img/hero-v62/materials-library.svg',
    news:'/img/hero-v62/news.svg',
    certificates:'/img/hero-v62/certificates.svg'
  };
  (cms.sections || []).filter(s=>s.type==='pageHero' && heroMap[s.page]).forEach(s=>{
    s.image=heroMap[s.page];s.imagePosition='center';s.imageFit='cover';
    s.imageAlt={
      tm:`${s.title?.tm || 'KÄMIRAN'} sahypasynyň tematiki wizualy`,
      ru:`Тематический визуал страницы «${s.title?.ru || 'KÄMIRAN'}»`,
      en:`${s.title?.en || 'KÄMIRAN'} page visual`
    };
  });

  (cms.materials || []).forEach((m,index)=>{
    const cid = m.courseId || (Array.isArray(m.courseIds) ? m.courseIds[0] : '') || String(m.courseCode||'').toLowerCase();
    const code = /^c\d+$/i.test(cid) ? cid.toLowerCase() : String(m.courseCode||'c01').toLowerCase();
    const scene = courseScenes[code] || sceneGeneral;
    const fileName = `${String(index+1).padStart(3,'0')}-${String(m.id).replace(/[^a-zA-Z0-9_-]/g,'-')}.svg`;
    const publicPath = `/img/materials/v62/${fileName}`;
    const titleTm = m.title?.tm || m.title?.ru || m.title?.en || m.id;
    const titleRu = m.title?.ru || m.title?.tm || m.title?.en || m.id;
    const titleEn = m.title?.en || m.title?.tm || m.title?.ru || m.id;
    m.image = publicPath;
    m.imagePosition = 'center'; m.imageFit='cover';
    m.imageAlt = {
      tm:`${titleTm} — tematiki okuw materialy`,
      ru:`${titleRu} — тематическая обложка учебного материала`,
      en:`${titleEn} — thematic training material cover`
    };
    if (cmsFile === CMS_FILES[0]) addGenerated(publicPath,`Material cover ${m.id} (${code.toUpperCase()})`,m.imageAlt,frame({id:`material-${m.id}`,scene,variant:index%palette.length,code:`${code.toUpperCase()} · ${String(index+1).padStart(3,'0')}`,mood:index%4===3?'light':'dark'}));
  });

  (cms.news || []).forEach((n,index)=>{
    const publicPath = `/img/news-v62/${String(index+1).padStart(2,'0')}-${String(n.id).replace(/[^a-zA-Z0-9_-]/g,'-')}.svg`;
    const scene = newsSceneMap[index % newsSceneMap.length];
    n.image = publicPath; n.imagePosition='center'; n.imageFit='cover';
    n.imageAlt = {
      tm:`${n.title?.tm || 'KÄMIRAN habary'} üçin tematiki wizual`,
      ru:`Тематическая иллюстрация новости «${n.title?.ru || n.title?.tm || 'KÄMIRAN'}»`,
      en:`Thematic visual for “${n.title?.en || n.title?.tm || 'KÄMIRAN news'}”`
    };
    if (cmsFile === CMS_FILES[0]) addGenerated(publicPath,`News cover ${n.id}`,n.imageAlt,frame({id:`news-${n.id}`,scene,width:1600,height:900,variant:(index+1)%palette.length,code:'KÄMIRAN · NEWS',mood:index===2?'light':'dark'}));
  });

  cms.release = {
    ...(cms.release || {}),
    version:'v62-final-visual-polish',
    builtAt:new Date().toISOString(),
    notes:'Unified sticky header, stronger brand contrast, baseline-aligned cards, original material/news visuals, formal certificate mockup, duplicate-control audit.'
  };
  writeJson(cmsFile,cms);
}

const baseSources = fs.existsSync(ASSET_FILE) ? readJson(ASSET_FILE) : [];
const generatedMap = new Map(createdSources.map(x=>[x.path,x]));
const merged = baseSources.filter(x=>!generatedMap.has(x.path));
for (const x of createdSources) merged.push({path:x.path,sourceUrl:x.sourceUrl,author:x.author,license:x.license,usage:x.usage});
merged.sort((a,b)=>String(a.path).localeCompare(String(b.path)));
writeJson(ASSET_FILE,merged);

for (const cmsFile of CMS_FILES) {
  const cms=readJson(cmsFile);
  const keep=(cms.mediaLibrary||[]).filter(x=>!createdSources.some(a=>a.path===x.path));
  const selectable=createdSources.map((x,i)=>({
    path:x.path,sourceUrl:x.sourceUrl,author:x.author,license:x.license,usage:x.usage,
    id:`v62-asset-${String(i+1).padStart(3,'0')}`,
    alt:x.alt||{tm:'KÄMIRAN wizual materialy',ru:'Визуальный материал KÄMIRAN',en:'KÄMIRAN visual asset'},
    objectPosition:'center',cropMode:'cover',enabled:true
  }));
  cms.mediaLibrary=[...keep,...selectable];
  writeJson(cmsFile,cms);
}

console.log(`KÄMIRAN v62 migration complete. Generated ${createdSources.length} original SVG assets.`);
