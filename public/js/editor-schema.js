/* One bounded vocabulary shared by administrator controls and the renderer. */
(function(r,f){if(typeof module==='object'&&module.exports)module.exports=f();else r.KamiranEditor=f();})(typeof window!=='undefined'?window:this,function(){
 'use strict';
 const fonts={site:'Inter, Arial, sans-serif',arial:'Arial, sans-serif',verdana:'Verdana, sans-serif',tahoma:'Tahoma, sans-serif',trebuchet:'"Trebuchet MS", sans-serif',georgia:'Georgia, serif',times:'"Times New Roman", serif',system:'system-ui, sans-serif'};
 const fontLabels={site:'Шрифт сайта',arial:'Arial',verdana:'Verdana',tahoma:'Tahoma',trebuchet:'Trebuchet MS',georgia:'Georgia',times:'Times New Roman',system:'Системный'};
 const pages={home:'Главная',catalog:'Программы',materials:'Материалы',tests:'Тесты',certificates:'Сертификаты (скрыты)',company:'О центре',enterprise:'Об ИП «Камиран»',tenders:'Тендеры',construction:'Строительство',news:'Новости',contacts:'Контакты'};
 const collections={home:['categories','courses'],catalog:['categories','courses'],materials:['materials'],tests:['tests'],certificates:['certificates'],company:[],enterprise:[],tenders:[],construction:[],news:['news'],contacts:[]};
 const labels={title:'Название / заголовок',subtitle:'Подзаголовок',body:'Основной текст',text:'Текст',description:'Описание',summary:'Краткое описание',image:'Фотография',imageAlt:'Описание фотографии',imagePosition:'Положение фотографии',imageFit:'Заполнение фотографии',icon:'Иконка',items:'Карточки / элементы',label:'Подпись',value:'Значение',contacts:'Контактная информация',phones:'Телефоны',emails:'Электронная почта',address:'Адрес',mapUrl:'Ссылка на карту',workingHours:'Время работы',gallery:'Фотографии',stats:'Показатели',companyAbout:'О центре',deliveryText:'Организация обучения',headerLogo:'Логотип',headerCta:'Кнопка заявки',trustNote:'Текст верхней полосы',footerText:'Текст подвала',copyright:'Авторское право',companyFeatures:'Преимущества',tagline:'Описание KÄMIRAN',copy:'Надписи страницы и форм'};
 const keyGroups={
 common:['details','request','viewAll','contactUs','documents','close','noResults','source','programme','hours','languages','format'],
 home:['companyTraining','onsiteTraining','languageCount','programmeCount','categories'],
 catalog:['catalog','search','allCategories','allHours','results','featured','certificate','accredited','audience','outcomes','modules','overview','courseContents','relatedMaterials','relatedTests','trainingFormat','included','requestConsultation'],
 materials:['materials','relatedMaterials','libraryLead','search','allProgrammes','allFormats','results','open','fileType'],
 tests:['tests','testsLead','search','allProgrammes','allFormats','results','knowledgeCheck','finalTest','practiceTest','questions','takeTest','submitTest','passed','failed','score','backTests'],
 contacts:['contacts','contactLead','phone','email','address','openMap','formTitle','name','companyName','selectProgramme','delivery','classroom','corporate','message','attachments','send','sending','requestSent'],
 tenders:['name','email','companyName','phone','message','send','sending','requestSent'],
 construction:['name','email','companyName','phone','message','send','sending','requestSent'],
 news:['news','latestNews','newsRead','relatedNews','requestConsultation'],
 certificates:['verify','verifyHint','certificateNumber','notFoundCertificate','holder','issued']
 };
 return {fonts,fontLabels,pages,collections,labels,keyGroups};
});
