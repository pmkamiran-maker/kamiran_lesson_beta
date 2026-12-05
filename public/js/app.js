'use strict';
(() => {
  const root = document.getElementById('app');
  const S = {
    cms: null,
    user: null,
    authConfig: null,
    lang: 'tm',
    path: location.pathname,
    query: new URLSearchParams(location.search),
    heroIndex: 0,
    heroUserPaused: false,
    heroCleanup: null,
    headerCleanup: null
  };

  const I = {
    tm: {
      home: 'Baş sahypa', catalog: 'Maksatnamalar', materials: 'Materiallar', tests: 'Testler', certificates: 'Şahadatnamalar', company: 'Merkez barada', news: 'Habarlar', contacts: 'Habarlaşmak',
      login: 'Giriş', register: 'Hasaba durmak', dashboard: 'Şahsy otag', logout: 'Çykmak', viewAll: 'Ählisini görmek', details: 'Giňişleýin', request: 'Arza bermek',
      hours: 'akademiki sagat', languages: 'Diller', format: 'Format', certificate: 'Şahadatnama', search: 'Gözleg', allCategories: 'Ähli ugurlar', allHours: 'Ähli dowamlylyk',
      results: 'netije', noResults: 'Netije tapylmady', programme: 'Maksatnama', audience: 'Kim üçin', outcomes: 'Okuwyň netijeleri', modules: 'Temalar we modullar',
      relatedMaterials: 'Baglanyşykly materiallar', relatedTests: 'Baglanyşykly testler', open: 'Açmak', finalTest: 'Jemleýji test', practiceTest: 'Amaly test', questions: 'sorag',
      takeTest: 'Testi başlamak', authRequired: 'Test üçin ilki giriş ediň.', submitTest: 'Netijäni görmek', passed: 'Geçdi', failed: 'Geçmedi', score: 'Netije', backTests: 'Testlere dolanmak',
      verify: 'Barlamak', certificateNumber: 'Şahadatnama belgisi', verifyHint: 'Şahadatnama belgisini ýa-da QR maglumatyny giriziň.', notFoundCertificate: 'Şahadatnama tapylmady.',
      verifiedCertificate: 'Şahadatnama tassyklandy', holder: 'Diňleýji', issued: 'Berlen senesi', aboutTitle: 'KÄMIRAN okuw merkezi', aboutLead: 'Senagat kärhanalary üçin işgär taýýarlygy we bilim barlagy.',
      experience: 'Tejribe we mümkinçilikler', documents: 'Resminamalar', contactUs: 'Biziň bilen habarlaşyň', phone: 'Telefon', email: 'E-mail', address: 'Salgy', openMap: 'Kartada açmak',
      formTitle: 'Okuw üçin arza', name: 'Ady', companyName: 'Kärhana', selectProgramme: 'Maksatnamany saýlaň', delivery: 'Okuw görnüşi', classroom: 'Okuw merkezinde', corporate: 'Korporatiw topar', onsite: 'Okuw meýdançasynda',
      message: 'Bellik', attachments: 'Faýllar (3-e çenli)', send: 'Arza ugratmak', sending: 'Ugradylýar…', requestSent: 'Arza kabul edildi.', required: 'Hökmany meýdanlary dolduryň.',
      signIn: 'Giriş', password: 'Açar söz', forgot: 'Açar sözi dikeltmek', google: 'Google arkaly giriş', noAccount: 'Hasabyňyz ýokmy?', haveAccount: 'Hasabyňyz barmy?', createAccount: 'Hasap döretmek',
      resetRequest: 'Dikeltmek üçin talap', resetInfo: 'E-mail adresiňizi giriziň. Hasap bar bolsa, dikeltmek talaby dörediler.', newPassword: 'Täze açar söz', savePassword: 'Açar sözi täzelemek',
      profile: 'Profil', testResults: 'Test netijeleri', save: 'Ýatda saklamak', saved: 'Ýatda saklandy', error: 'Ýalňyşlyk', notFound: 'Sahypa tapylmady', toHome: 'Baş sahypa',
      newsRead: 'Habary okamak', source: 'Çeşme', allFormats: 'Ähli görnüşler', allProgrammes: 'Ähli maksatnamalar', libraryLead: 'Okuw materiallaryny maksatnama, dil we faýl görnüşi boýunça tapyň.',
      testsLead: 'Bilimi barlamak üçin jemleýji we amaly testler.', terms: 'KÄMIRAN okuw portaly', menu: 'Menýu', duration: 'Dowamlylygy', trainingFormat: 'Okuw görnüşi',
      featured: 'Saýlanan', latestNews: 'Soňky habarlar', categories: 'Okuw ugurlary', resources: 'Okuw resurslary', overview: 'Maksatnama barada', courseContents: 'Okuw mazmuny',
      requestConsultation: 'Maslahat alyň', included: 'Okuw paketine girýär', accredited: 'Resminamalaşdyrylan okuw', knowledgeCheck: 'Bilim barlagy', published: 'Çap edilen', relatedNews: 'Baglanyşykly habarlar',
      fileType: 'Faýl görnüşi', homeLabel: 'Baş sahypa', mobileNav: 'Mobil menýu', verified: 'Tassyklandy', close: 'Ýapmak', contactLead: 'Okuw formadyny, möhletini we toparyň düzümini bilelikde kesgitläliň.',
      programmeCount: '18 okuw maksatnamasy', languageCount: 'TM / RU / EN', companyTraining: 'Korporatiw okuw', onsiteTraining: 'Okuw meýdançalary', learnMore: 'Maglumat almak'
    },
    ru: {
      home: 'Главная', catalog: 'Программы', materials: 'Материалы', tests: 'Тесты', certificates: 'Сертификаты', company: 'О центре', news: 'Новости', contacts: 'Контакты',
      login: 'Вход', register: 'Регистрация', dashboard: 'Личный кабинет', logout: 'Выйти', viewAll: 'Смотреть все', details: 'Подробнее', request: 'Оставить заявку',
      hours: 'академ. часов', languages: 'Языки', format: 'Формат', certificate: 'Сертификат', search: 'Поиск', allCategories: 'Все направления', allHours: 'Любая длительность',
      results: 'результатов', noResults: 'Ничего не найдено', programme: 'Программа', audience: 'Кому подходит', outcomes: 'Результаты обучения', modules: 'Темы и модули',
      relatedMaterials: 'Материалы программы', relatedTests: 'Тесты программы', open: 'Открыть', finalTest: 'Итоговый тест', practiceTest: 'Тренировочный тест', questions: 'вопросов',
      takeTest: 'Пройти тест', authRequired: 'Чтобы пройти тест, сначала войдите в аккаунт.', submitTest: 'Показать результат', passed: 'Зачёт', failed: 'Не зачёт', score: 'Результат', backTests: 'К списку тестов',
      verify: 'Проверить', certificateNumber: 'Номер сертификата', verifyHint: 'Введите номер сертификата или значение из QR.', notFoundCertificate: 'Сертификат не найден.',
      verifiedCertificate: 'Сертификат подтверждён', holder: 'Слушатель', issued: 'Дата выдачи', aboutTitle: 'Учебный центр KÄMIRAN', aboutLead: 'Подготовка персонала и проверка знаний для промышленных предприятий.',
      experience: 'Опыт и возможности', documents: 'Документы', contactUs: 'Связаться с нами', phone: 'Телефон', email: 'E-mail', address: 'Адрес', openMap: 'Открыть карту',
      formTitle: 'Заявка на обучение', name: 'Имя', companyName: 'Компания', selectProgramme: 'Выберите программу', delivery: 'Формат обучения', classroom: 'В учебном центре', corporate: 'Корпоративная группа', onsite: 'На учебной площадке',
      message: 'Комментарий', attachments: 'Файлы (до 3)', send: 'Отправить заявку', sending: 'Отправляется…', requestSent: 'Заявка принята.', required: 'Заполните обязательные поля.',
      signIn: 'Войти', password: 'Пароль', forgot: 'Восстановить пароль', google: 'Войти через Google', noAccount: 'Нет аккаунта?', haveAccount: 'Уже есть аккаунт?', createAccount: 'Создать аккаунт',
      resetRequest: 'Запрос восстановления', resetInfo: 'Введите e-mail. Если аккаунт существует, будет создан запрос на восстановление.', newPassword: 'Новый пароль', savePassword: 'Обновить пароль',
      profile: 'Профиль', testResults: 'Результаты тестов', save: 'Сохранить', saved: 'Сохранено', error: 'Ошибка', notFound: 'Страница не найдена', toHome: 'На главную',
      newsRead: 'Читать новость', source: 'Источник', allFormats: 'Все форматы', allProgrammes: 'Все программы', libraryLead: 'Найдите учебные материалы по программе, языку и формату.',
      testsLead: 'Итоговые и тренировочные тесты для проверки знаний.', terms: 'Портал обучения KÄMIRAN', menu: 'Меню', duration: 'Продолжительность', trainingFormat: 'Формат обучения',
      featured: 'Рекомендуем', latestNews: 'Последние новости', categories: 'Направления обучения', resources: 'Учебные ресурсы', overview: 'О программе', courseContents: 'Содержание обучения',
      requestConsultation: 'Получить консультацию', included: 'Входит в обучение', accredited: 'Документированное обучение', knowledgeCheck: 'Проверка знаний', published: 'Опубликовано', relatedNews: 'Другие новости',
      fileType: 'Формат файла', homeLabel: 'Главная', mobileNav: 'Мобильное меню', verified: 'Подтверждено', close: 'Закрыть', contactLead: 'Согласуем формат, сроки и состав группы для вашего предприятия.',
      programmeCount: '18 учебных программ', languageCount: 'TM / RU / EN', companyTraining: 'Корпоративное обучение', onsiteTraining: 'Обучение на учебных площадках', learnMore: 'Получить информацию'
    },
    en: {
      home: 'Home', catalog: 'Programmes', materials: 'Materials', tests: 'Tests', certificates: 'Certificates', company: 'About', news: 'News', contacts: 'Contacts',
      login: 'Login', register: 'Register', dashboard: 'Account', logout: 'Log out', viewAll: 'View all', details: 'Details', request: 'Request training',
      hours: 'academic hours', languages: 'Languages', format: 'Format', certificate: 'Certificate', search: 'Search', allCategories: 'All areas', allHours: 'Any duration',
      results: 'results', noResults: 'Nothing found', programme: 'Programme', audience: 'Who it is for', outcomes: 'Learning outcomes', modules: 'Topics and modules',
      relatedMaterials: 'Programme materials', relatedTests: 'Programme tests', open: 'Open', finalTest: 'Final test', practiceTest: 'Practice test', questions: 'questions',
      takeTest: 'Take test', authRequired: 'Please sign in before taking a test.', submitTest: 'Show result', passed: 'Passed', failed: 'Not passed', score: 'Score', backTests: 'Back to tests',
      verify: 'Verify', certificateNumber: 'Certificate number', verifyHint: 'Enter the certificate number or QR value.', notFoundCertificate: 'Certificate not found.',
      verifiedCertificate: 'Certificate verified', holder: 'Learner', issued: 'Issue date', aboutTitle: 'KÄMIRAN Training Center', aboutLead: 'Workforce training and knowledge assessment for industrial enterprises.',
      experience: 'Experience and capabilities', documents: 'Documents', contactUs: 'Contact us', phone: 'Phone', email: 'E-mail', address: 'Address', openMap: 'Open map',
      formTitle: 'Training request', name: 'Name', companyName: 'Company', selectProgramme: 'Select programme', delivery: 'Training format', classroom: 'At training center', corporate: 'Corporate group', onsite: 'At training venue',
      message: 'Comment', attachments: 'Files (up to 3)', send: 'Send request', sending: 'Sending…', requestSent: 'Request received.', required: 'Complete the required fields.',
      signIn: 'Sign in', password: 'Password', forgot: 'Reset password', google: 'Continue with Google', noAccount: 'No account?', haveAccount: 'Already registered?', createAccount: 'Create account',
      resetRequest: 'Password reset request', resetInfo: 'Enter your e-mail. If the account exists, a reset request will be created.', newPassword: 'New password', savePassword: 'Update password',
      profile: 'Profile', testResults: 'Test results', save: 'Save', saved: 'Saved', error: 'Error', notFound: 'Page not found', toHome: 'Home',
      newsRead: 'Read news', source: 'Source', allFormats: 'All formats', allProgrammes: 'All programmes', libraryLead: 'Find training materials by programme, language and file type.',
      testsLead: 'Final and practice tests for knowledge assessment.', terms: 'KÄMIRAN training portal', menu: 'Menu', duration: 'Duration', trainingFormat: 'Training format',
      featured: 'Featured', latestNews: 'Latest news', categories: 'Training directions', resources: 'Training resources', overview: 'Programme overview', courseContents: 'Course content',
      requestConsultation: 'Get consultation', included: 'Included in training', accredited: 'Documented training', knowledgeCheck: 'Knowledge assessment', published: 'Published', relatedNews: 'Related news',
      fileType: 'File type', homeLabel: 'Home', mobileNav: 'Mobile menu', verified: 'Verified', close: 'Close', contactLead: 'We will coordinate delivery, timing and group composition for your enterprise.',
      programmeCount: '18 training programmes', languageCount: 'TM / RU / EN', companyTraining: 'Corporate training', onsiteTraining: 'Classroom training', learnMore: 'Get information'
    }
  };

  const t = key => {
    const page=(S.cms?.pages||[]).find(p=>p.path===S.path||((p.path==='/catalog'&&S.path.startsWith('/courses/'))||(p.path==='/news'&&S.path.startsWith('/news/'))));
    const value=page?.copy?.[key]?.[S.lang];
    return value!==undefined?value:(S.cms?.uiLabels?.[S.lang]?.[key] ?? I[S.lang]?.[key] ?? I.tm[key] ?? key);
  };
  const esc = value => String(value ?? '').replace(/[&<>'"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
  const L = (value, lang = S.lang) => value && typeof value === 'object' && !Array.isArray(value) ? String(value[lang] ?? value.tm ?? value.ru ?? value.en ?? '') : String(value ?? '');
  const api = async (url, options = {}) => {
    const response = await fetch(url, {
      credentials: 'same-origin',
      headers: {...(options.body && typeof options.body === 'string' ? {'Content-Type':'application/json'} : {}), ...(options.headers || {})},
      ...options
    });
    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('json') ? await response.json() : await response.text();
    if (!response.ok) {
      const error = new Error(authError(data?.code,(data && data.error) || `HTTP ${response.status}`));
      error.code=data?.code;
      error.status = response.status;
      throw error;
    }
    return data;
  };

  const ACCOUNT_TEXT={
    tm:{firstName:'Ady',lastName:'Familiýasy',currentPassword:'Häzirki açar söz',adminPanel:'Dolandyryş paneli',security:'Hasabyň howpsuzlygy',passwordHelp:'Açar söz azyndan 8 nyşandan ybarat bolmaly.',setupTitle:'Hasaby goramak',setupText:'Başlangyç wagtlaýyn açar sözüni öz açar sözüňiz bilen çalşyň. Soňra dolandyryş paneli açylar.',profileSetup:'Dowam etmek üçin adyňyzy we familiýaňyzy dolduryň.',profileEmailHelp:'E-mail üýtgetmek üçin häzirki açar sözüňizi giriziň.',linkGoogle:'Google hasaby birikdirmek',staffTests:'Testler bölümine geçmek',accessDenied:'Elýeterlilik çäklendirilen',accessText:'Bu bölüm diňe administrator tarapyndan ygtyýar berlen işgärler üçin açyk.',studentWelcome:'KÄMIRAN-a hoş geldiňiz',studentText:'Maksatnamalary we okuw materiallaryny görüň ýa-da okuw üçin arza beriň.',passwordSuccess:'Açar söz täzelendi.',profileSaved:'Profil täzelendi.',loginRegistration:'Täze hasap döretmek',RECOVERY_REQUESTED:'Talap hasaba alyndy. Şahsyýetiňizi tassyklamak üçin okuw merkezi bilen habarlaşyň.',role:{guest:'Myhman',user:'Ulanyjy',student:'Diňleýji',manager:'Menejer',teacher:'Mugallym',moderator:'Moderator',admin:'Administrator',superadmin:'Saýtyň eýesi'}},
    ru:{firstName:'Имя',lastName:'Фамилия',currentPassword:'Текущий пароль',adminPanel:'Панель управления',security:'Безопасность аккаунта',passwordHelp:'Пароль — не менее 8 символов.',setupTitle:'Защитите учётную запись',setupText:'Замените начальный временный пароль своим. После сохранения откроется панель управления.',profileSetup:'Укажите имя и фамилию, чтобы завершить настройку профиля.',profileEmailHelp:'Для изменения email введите текущий пароль.',linkGoogle:'Привязать Google к аккаунту',staffTests:'Открыть раздел тестов',accessDenied:'Доступ ограничен',accessText:'Раздел доступен только сотрудникам с правами, выданными администратором.',studentWelcome:'Добро пожаловать в KÄMIRAN',studentText:'Выберите программу, откройте учебные материалы или оставьте заявку на обучение.',passwordSuccess:'Пароль изменён.',profileSaved:'Профиль обновлён.',loginRegistration:'Зарегистрироваться',RECOVERY_REQUESTED:'Запрос зарегистрирован. Свяжитесь с учебным центром для подтверждения личности и восстановления доступа.',role:{guest:'Гость',user:'Пользователь',student:'Учащийся',manager:'Менеджер',teacher:'Преподаватель',moderator:'Модератор',admin:'Администратор',superadmin:'Владелец сайта'}},
    en:{firstName:'First name',lastName:'Last name',currentPassword:'Current password',adminPanel:'Management panel',security:'Account security',passwordHelp:'Use at least 8 characters.',setupTitle:'Secure your account',setupText:'Replace the initial temporary password with your own. The management panel will open after saving.',profileSetup:'Enter your first and last name to complete your profile.',profileEmailHelp:'Enter your current password to change your email.',linkGoogle:'Link your Google account',staffTests:'Open tests',accessDenied:'Access restricted',accessText:'This section is available only to staff authorised by the administrator.',studentWelcome:'Welcome to KÄMIRAN',studentText:'Explore programmes and training materials or submit a training request.',passwordSuccess:'Password changed.',profileSaved:'Profile updated.',loginRegistration:'Create an account',RECOVERY_REQUESTED:'Request recorded. Contact the training centre to verify your identity and restore access.',role:{guest:'Guest',user:'User',student:'Student',manager:'Manager',teacher:'Teacher',moderator:'Moderator',admin:'Administrator',superadmin:'Site owner'}}
  };
  const at=key=>ACCOUNT_TEXT[S.lang]?.[key]||ACCOUNT_TEXT.en[key]||key;
  const canTests=()=>Boolean(S.user?.permissions?.tests);
  const canCms=()=>Boolean(S.user?.permissions?.cms);
  const protectedTestLink=href=>{try{return /^\/tests?(?:\/|$)/.test(new URL(href||'',location.origin).pathname);}catch{return false;}};
  const AUTH_ERRORS={
    FIRST_NAME_REQUIRED:['Adyňyzy giriziň.','Укажите имя.','Enter your first name.'],
    LAST_NAME_REQUIRED:['Familiýaňyzy giriziň.','Укажите фамилию.','Enter your last name.'],
    NAME_INVALID:['Ady we familiýany barlaň.','Проверьте имя и фамилию.','Check your first and last name.'],
    EMAIL_INVALID:['Dogry e-mail giriziň.','Укажите корректный email.','Enter a valid email address.'],
    EMAIL_EXISTS:['Bu e-mail bilen hasap eýýäm bar.','Аккаунт с таким email уже существует.','An account with this email already exists.'],
    PASSWORD_INVALID:['Açar söz 8–200 nyşan bolmaly.','Пароль должен содержать от 8 до 200 символов.','Use a password of 8–200 characters.'],
    PASSWORD_UNCHANGED:['Başga açar söz saýlaň.','Новый пароль должен отличаться от текущего.','Choose a different password.'],
    INVALID_CREDENTIALS:['E-mail ýa-da açar söz nädogry.','Неверный email или пароль.','Invalid email or password.'],
    CURRENT_PASSWORD_INVALID:['Häzirki açar sözüňizi barlaň.','Проверьте текущий пароль.','Check your current password.'],
    TOO_MANY_ATTEMPTS:['Gaty köp synanyşyk. Soňrak gaýtalaň.','Слишком много попыток. Повторите позже.','Too many attempts. Try again later.'],
    AUTH_REQUIRED:['Hasabyňyza giriň.','Войдите в аккаунт.','Please sign in.'],
    TESTS_FORBIDDEN:['Testlere elýeterlilik ýok.','Нет полномочий для доступа к тестам.','You are not authorised to access tests.'],
    ACCESS_DENIED:['Elýeterlilik çäklendirilen.','Недостаточно прав.','Access denied.'],
    RESET_INVALID:['Dikeltmek salgysy nädogry ýa-da möhleti gutardy.','Ссылка восстановления недействительна или истекла.','Reset link is invalid or expired.'],
    GOOGLE_NOT_CONFIGURED:['Google girişi entek sazlanmady. E-mail bilen giriň.','Google ещё не настроен. Используйте вход по email.','Google sign-in is not configured. Use email sign-in.'],
    GOOGLE_STATE_INVALID:['Google girişini täzeden başlaň.','Начните вход через Google заново.','Restart Google sign-in.'],
    GOOGLE_LINK_REQUIRED:['Ilki e-mail we açar söz bilen giriň. Soňra profilde Google hasaby birikdiriň.','Этот email уже зарегистрирован. Войдите по паролю и привяжите Google в профиле.','This email is already registered. Sign in with your password, then link Google in your profile.'],
    GOOGLE_LINK_CONFLICT:['Başga Google hasaby eýýäm birikdirilen.','Уже привязан другой аккаунт Google.','A different Google account is already linked.'],
    GOOGLE_EMAIL_UNVERIFIED:['Google e-mail tassyklanmady.','Google не подтвердил email аккаунта.','Google has not verified the email.'],
    ACCOUNT_DISABLED:['Hasap öçürilen. Administrator bilen habarlaşyň.','Аккаунт отключён. Обратитесь к администратору.','Account disabled. Contact the administrator.'],
    GOOGLE_FAILED:['Google arkaly giriş başartmady. Täzeden synanyşyň.','Не удалось войти через Google. Повторите попытку.','Google sign-in failed. Try again.'],
    INITIAL_LOCAL_ONLY:['Ilki localhost-da wagtlaýyn açar sözüni üýtgediň.','Сначала измените временный пароль на localhost.','Change the temporary password on localhost first.']
  };
  function authError(code,fallback=''){const list=AUTH_ERRORS[code];return list?list[['tm','ru','en'].indexOf(S.lang)]:fallback||t('error');}
  function restrictedTests(){return header()+`<main class="section"><div class="container narrow"><div class="content-card"><h1>${at('accessDenied')}</h1><p>${at('accessText')}</p><a class="btn btn-primary" href="${S.user?'/dashboard':'/login'}" data-link>${S.user?t('dashboard'):t('signIn')}</a></div></div></main>`+footer();}

  const icons = {
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    shield: '<path d="M12 3l7 3v5c0 5-3.2 8.4-7 10-3.8-1.6-7-5-7-10V6l7-3Z"/><path d="m9 12 2 2 4-5"/>',
    building: '<path d="M4 21V7l8-4 8 4v14M8 10h2m4 0h2M8 14h2m4 0h2M10 21v-4h4v4"/>',
    file: '<path d="M6 2h8l4 4v16H6z"/><path d="M14 2v5h5M9 12h6m-6 4h6"/>',
    book: '<path d="M3 5a4 4 0 0 1 4-2h5v17H7a4 4 0 0 0-4 2V5Zm18 0a4 4 0 0 0-4-2h-5v17h5a4 4 0 0 1 4 2V5Z"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    award: '<circle cx="12" cy="8" r="5"/><path d="m8 12-2 9 6-3 6 3-2-9"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 4.5 6 4.5 9S15 18 12 21c-3-3-4.5-6-4.5-9S9 6 12 3Z"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',
    pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    phone: '<path d="M5 4h4l2 5-3 2a16 16 0 0 0 5 5l2-3 5 2v4c0 1-1 2-2 2C9 20 4 15 3 6c0-1 1-2 2-2Z"/>',
    mail: '<path d="M3 5h18v14H3V5Zm1 2 8 6 8-6"/>',
    filter: '<path d="M4 5h16l-6 7v6l-4 2v-8L4 5Z"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 13v7H4V6h7"/>'
  };
  const icon = (name, className = '') => `<svg class="${esc(className)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.file}</svg>`;
  const iconAsset = (source, fallback = 'shield') => String(source || '').startsWith('/')
    ? `<img class="asset-icon" src="${esc(source)}" alt="" aria-hidden="true">`
    : icon(source || fallback);

  const imageAlt = entity => L(entity?.imageAlt) || L(entity?.title) || 'KÄMIRAN';
  const imageStyle = entity => `object-position:${esc(entity?.imagePosition || 'center')};object-fit:${esc(entity?.imageFit || entity?.cropMode || 'cover')}`;
  const imageTag = (entity, fallback, className = '', eager = false) => `<img class="${esc(className)}" src="${esc(entity?.image || fallback)}" alt="${esc(imageAlt(entity))}" style="${imageStyle(entity)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'}>`;
  const categoryOf = course => (S.cms.categories || []).find(category => category.id === course?.category);
  const courseById = id => (S.cms.courses || []).find(course => course.id === id || course.code === id);
  const courseFor = item => courseById(item?.courseId) || (S.cms.courses || []).find(course => (item?.courseIds || []).includes(course.id) || item?.courseCode === course.code);
  const activeNav = href => (href === '/' ? S.path === '/' : S.path === href || S.path.startsWith(`${href}/`));

  function applyTheme() {
    const theme = S.cms.theme || {};
    const rootStyle = document.documentElement.style;
    const map = {
      primary: '--petrol', primaryDark: '--petrol-800', primaryDeep: '--petrol-950', primarySoft: '--petrol-100',
      accent: '--apricot', accentDark: '--apricot-700', accentSoft: '--apricot-100', bg: '--bg', surface: '--surface',
      surfaceAlt: '--surface-alt', border: '--line', text: '--text', ink: '--ink', muted: '--muted', shadow: '--shadow', shadowLg: '--shadow-lg'
    };
    for (const [key, cssVar] of Object.entries(map)) if (theme[key]) rootStyle.setProperty(cssVar, theme[key]);
    if (theme.radius) rootStyle.setProperty('--radius', `${Number(theme.radius)}px`);
  }

  function setLang(lang) {
    if (!['tm','ru','en'].includes(lang)) return;
    S.lang = lang;
    localStorage.setItem('kamiran_lang', lang);
    document.documentElement.lang = lang;
    document.cookie='kamiran_lang='+lang+'; Path=/; SameSite=Lax';
    render({preserveScroll: true});
  }

  function header() {
    const settings = S.cms.settings || {};
    const contacts = settings.contacts || {};
    const nav = (S.cms.navigation || []).filter(item => item.enabled !== false && (canTests() || !protectedTestLink(item.href))).sort((a,b) => Number(a.order || 0) - Number(b.order || 0));
    const phone = contacts.phones?.[0] || '';
    return `
      <header class="site-header">
        <div class="header-utility">
          <div class="container utility-inner">
            <span class="utility-trust">${icon('shield')} ${esc(L(settings.trustNote) || L(settings.tagline))}</span>
            <div class="utility-contacts">
              ${phone ? `<a href="tel:${esc(phone.replace(/\s/g,''))}">${icon('phone')} ${esc(phone)}</a>` : ''}
              ${contacts.emails?.[0] ? `<a href="mailto:${esc(contacts.emails[0])}">${icon('mail')} ${esc(contacts.emails[0])}</a>` : ''}
            </div>
          </div>
        </div>
        <div class="container header-inner">
          <a class="brand" href="/" data-link aria-label="KÄMIRAN">
            <img src="${esc(settings.headerLogo||'/img/ui/kamiran-logo-header.png')}" alt="KÄMIRAN">
          </a>
          <nav class="main-nav" aria-label="${esc(t('menu'))}">
            ${nav.map(item => `<a class="nav-link ${activeNav(item.href) ? 'active' : ''}" href="${esc(item.href)}" data-link>${esc(L(item.label))}</a>`).join('')}
          </nav>
          <div class="header-actions">
            <div class="lang-switch" aria-label="${esc(t('languages'))}">
              ${['tm','ru','en'].map(lang => `<button type="button" data-lang="${lang}" class="${S.lang === lang ? 'active' : ''}" aria-pressed="${S.lang === lang}">${lang.toUpperCase()}</button>`).join('')}
            </div>
            <a class="header-cta" href="/contacts" data-link>${esc(L(settings.headerCta) || t('request'))}</a>
            <a class="account-button ${S.user?'account-signed-in':''}" title="${esc(S.user?.name||t('login'))}" href="${S.user ? '/dashboard' : '/login'}" data-link aria-label="${esc(S.user ? t('dashboard') : t('login'))}">${icon('user')}${S.user?`<span class="account-full-name">${esc(S.user.name)}</span>`:''}</a>
            <button class="menu-button" data-action="menu" type="button" aria-controls="mobileMenu" aria-label="${esc(t('mobileNav'))}" aria-expanded="false">${icon('menu')}</button>
          </div>
        </div>
        <div class="mobile-menu-backdrop" data-action="menu-backdrop" hidden></div>
        <div class="mobile-menu" id="mobileMenu" role="dialog" aria-modal="true" aria-label="${esc(t('mobileNav'))}" aria-hidden="true" inert>
          <div class="mobile-menu-head">
            <strong>KÄMIRAN</strong>
            <button type="button" data-action="menu-close" aria-label="${esc(t('close'))}">×</button>
          </div>
          ${nav.map(item => `<a class="mobile-link ${activeNav(item.href) ? 'active' : ''}" href="${esc(item.href)}" data-link>${esc(L(item.label))}<span>→</span></a>`).join('')}
          <a class="btn btn-accent mobile-request" href="/contacts" data-link>${esc(t('request'))}</a>
          ${canCms()?`<a class="mobile-link" href="/admin?tab=builder">${et('Saýt konstruktory','Конструктор сайта','Site builder')}<span>→</span></a>`:''}
          <a class="mobile-account" href="${S.user ? '/dashboard' : '/login'}" data-link>${icon('user')} ${esc(S.user ? S.user.name : t('login'))}</a>
        </div>
      </header>`;
  }

  function footer() {
    const settings = S.cms.settings || {};
    const contacts = settings.contacts || {};
    const nav = (S.cms.navigation || []).filter(item => item.enabled !== false && (canTests() || !protectedTestLink(item.href))).sort((a,b) => Number(a.order || 0) - Number(b.order || 0));
    return `
      <footer class="site-footer">
        <div class="footer-accent"></div>
        <div class="container footer-main">
          <div class="footer-grid">
            <div class="footer-brand">
              <img src="/img/ui/kamiran-logo-header.png" alt="KÄMIRAN">
              <p>${esc(L(settings.footerText) || L(settings.tagline))}</p>
              <div class="footer-badges"><span>${t('programmeCount')}</span><span>${t('languageCount')}</span></div>
            </div>
            <div>
              <div class="footer-title">${t('programme')}</div>
              <div class="footer-links">${nav.slice(0,4).map(item => `<a href="${esc(item.href)}" data-link>${esc(L(item.label))}</a>`).join('')}</div>
            </div>
            <div>
              <div class="footer-title">KÄMIRAN</div>
              <div class="footer-links">${nav.slice(4).map(item => `<a href="${esc(item.href)}" data-link>${esc(L(item.label))}</a>`).join('')}</div>
            </div>
            <div>
              <div class="footer-title">${t('contactUs')}</div>
              <div class="footer-links footer-contacts">
                ${(contacts.phones || []).map(value => `<a href="tel:${esc(String(value).replace(/\s/g,''))}">${icon('phone')}<span>${esc(value)}</span></a>`).join('')}
                ${(contacts.emails || []).map(value => `<a href="mailto:${esc(value)}">${icon('mail')}<span>${esc(value)}</span></a>`).join('')}
                <span>${icon('pin')}<span>${esc(L(contacts.address))}</span></span>
              </div>
            </div>
          </div>
          <div class="footer-bottom">
            <span>${esc(settings.copyright || '© KÄMIRAN')} · ${new Date().getFullYear()}</span>
            <span>${esc(t('terms'))} · TM / RU / EN</span>
          </div>
        </div>
      </footer>`;
  }

  const buttons = (list = [], className = '') => list?.length ? `<div class="hero-actions ${esc(className)}">${list.map(button => {
    const href = button.href || '#';
    const type = button.style === 'accent' ? 'btn-accent' : button.style === 'light' ? 'btn-light' : button.style === 'secondary' ? 'btn-secondary' : 'btn-primary';
    return `<a class="btn ${type}" href="${esc(href)}" ${href.startsWith('/') ? 'data-link' : ''}>${esc(L(button.label))}${icon('arrow')}</a>`;
  }).join('')}</div>` : '';

  function sectionHeading(section, inverse = false) {
    return `<div class="section-heading ${inverse ? 'inverse' : ''}"><div><span class="eyebrow">KÄMIRAN</span><h2>${esc(L(section.title))}</h2></div>${L(section.subtitle) ? `<p>${esc(L(section.subtitle))}</p>` : ''}</div>`;
  }


  function heroLabels() {
    return {
      tm: {previous:'Öňki banner', next:'Indiki banner', slide:'Banner', pause:'Çalşygy saklatmak', play:'Çalşygy dowam etdirmek'},
      ru: {previous:'Предыдущий баннер', next:'Следующий баннер', slide:'Баннер', pause:'Приостановить смену', play:'Продолжить смену'},
      en: {previous:'Previous banner', next:'Next banner', slide:'Banner', pause:'Pause rotation', play:'Resume rotation'}
    }[S.lang];
  }

  function heroSlider(section) {
    const settings = S.cms.settings || {};
    const slides = (Array.isArray(section.slides) && section.slides.length ? section.slides : settings.heroSlides || [section]).slice(0,5);
    const interval = Number(settings.heroIntervalMs || section.intervalMs || 10000);
    const labels = heroLabels();
    const initial = Math.min(S.heroIndex || 0, slides.length - 1);
    const renderSlide = (slide,index) => `<article class="hero-slide ${index === initial ? 'active' : ''}" data-hero-slide="${index}" aria-hidden="${index === initial ? 'false' : 'true'}" ${index !== initial ? 'inert' : ''} style="--hero-position:${esc(slide.imagePosition || 'center')}">
      <img class="hero-slide-image" src="${esc(slide.image || section.image)}" alt="${esc(L(slide.imageAlt) || L(slide.title) || 'KÄMIRAN')}" style="object-position:${esc(slide.imagePosition || 'center')}" ${index === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}>
      <div class="hero-slide-overlay"></div>
      <div class="hero-slide-grid"></div>
      <div class="container hero-slide-inner">
        <div class="hero-slide-copy">
          <span class="hero-kicker">${icon('shield')}${esc(L(slide.eyebrow) || L(section.eyebrow) || L(settings.heroKicker) || 'KÄMIRAN')}</span>
          <h1>${esc(L(slide.title) || L(section.title))}</h1>
          <p>${esc(L(slide.body) || L(section.body) || L(section.subtitle))}</p>
          ${buttons(slide.buttons || section.buttons)}
          <div class="hero-trust-row">
            <span>${icon('check')}${t('companyTraining')}</span>
            <span>${icon('check')}${t('onsiteTraining')}</span>
            <span>${icon('check')}${t('knowledgeCheck')}</span>
          </div>
        </div>
        <aside class="hero-photo-facts">
          <span class="hero-fact-mark">KÄMIRAN</span>
          <strong>${esc(L(settings.tagline))}</strong>
          <div class="hero-fact-grid">
            <span><b>18</b>${t('programme')}</span>
            <span><b>240+</b>${t('materials')}</span>
            ${canTests()?`<span><b>122</b>${t('tests')}</span>`:`<span><b>${icon('award')}</b>${t('certificates')}</span>`}
            <span><b>TM/RU/EN</b>${t('languages')}</span>
          </div>
        </aside>
      </div>
    </article>`;
    return `<section class="hero-slider" data-hero-slider data-interval="${interval}" aria-roledescription="carousel" aria-label="KÄMIRAN">
      <div class="hero-slides">${slides.map(renderSlide).join('')}</div>
      <div class="container hero-slider-controls">
        <div class="hero-slider-nav">
          <button type="button" class="hero-slider-arrow" data-hero-prev aria-label="${esc(labels.previous)}">←</button>
          <div class="hero-slider-dots">${slides.map((_,index) => `<button type="button" class="hero-dot ${index === 0 ? 'active' : ''}" data-hero-dot="${index}" aria-label="${esc(labels.slide)} ${index + 1}" aria-current="${index === 0 ? 'true' : 'false'}"></button>`).join('')}</div>
          <button type="button" class="hero-slider-arrow" data-hero-next aria-label="${esc(labels.next)}">→</button>
        </div>
        <div class="hero-slider-status"><span data-hero-current>01</span><i></i><span>${String(slides.length).padStart(2,'0')}</span></div>
        <button type="button" class="hero-slider-pause" data-hero-pause aria-label="${esc(labels.pause)}" aria-pressed="false"><span data-hero-pause-icon aria-hidden="true">Ⅱ</span></button>
        <div class="hero-progress" aria-hidden="true"><span data-hero-progress></span></div>
      </div>
    </section>`;
  }

  function certificateMockup(compact = false) {
    const settings = S.cms.settings || {};
    const reference = settings.certificateReference || {};
    const number = String(reference.demoNumber || '0000000').padStart(7,'0');
    return `<div class="certificate-web-mockup ${compact ? 'compact' : ''}" data-reference="${esc(reference.image || '/img/certificates/kamiran-certificate-reference.png')}">
      <div class="certificate-pattern"></div>
      <div class="certificate-outer-frame">
        <div class="certificate-inner-frame">
          <header class="certificate-web-head">
            <img src="/img/ui/kamiran-logo-header.png" alt="KÄMIRAN">
            <div><strong>«KÄMIRAN» HUSUSY KÄRHANASY</strong><span>“KAMIRAN” INDIVIDUAL ENTERPRISE</span><small>Ministry of Education of Turkmenistan Licence № 1-15-24-208</small></div>
          </header>
          <div class="certificate-web-title"><h3>ŞAHADATNAMA</h3><strong>CERTIFICATE</strong></div>
          <div class="certificate-web-body">
            <b>ŞU ŞAHADATNAMA</b>
            <div class="certificate-blank certificate-blank-name"></div>
            <p>onuň «KÄMIRAN» hususy kärhanasynyň okuw merkezinde degişli okuw maksatnamasyny üstünlikli tamamlandygy barada berildi.</p>
            <b>THIS IS TO CERTIFY THAT</b>
            <div class="certificate-blank certificate-blank-name"></div>
            <p>successfully completed the selected industrial safety training programme at the KÄMIRAN Training Center.</p>
            <small>Bu resminama bilim derejesini tassyklaýan resminama däldir.<br>This document does not constitute proof of education.</small>
          </div>
          <div class="certificate-web-signatures">
            <div><b>BERLEN WAGTY / DATE OF ISSUE:</b><span></span><small>HEREKET EDÝÄN MÖHLETI 3 ÝYL<br>VALIDITY PERIOD 3 YEARS</small></div>
            <div><span class="signature-line"></span><b>R.H. ABDULLAÝEW</b><small>DIRECTOR OF «KÄMIRAN» IE</small></div>
          </div>
          <footer class="certificate-web-footer"><span>Aşgabat ş., Beýik S. Türkmenbaşy şaýoly, 81 · tm.kamiran@gmail.com · +993 62 09 00 09</span><strong>№ ${esc(number)}</strong></footer>
        </div>
      </div>
    </div>`;
  }

  function pageHero(page) {
    if(S.managedRender)return '';
    const section = (S.cms.sections || []).find(item => item.page === page && item.type === 'pageHero' && item.enabled !== false);
    if (!section) return '';
    return renderPageHero(section);
  }
  function renderPageHero(section){
    return `<section class="page-hero premium-page-hero" style="--page-image:url('${esc(section.image || '/img/hero/home-industrial-training.jpg')}');--page-position:${esc(section.imagePosition || 'center')}">
      <div class="page-hero-overlay"></div>
      <div class="container page-hero-inner">
        <div class="breadcrumbs"><a href="/" data-link>${t('homeLabel')}</a><span>${icon('arrow')}</span><span>${esc(L(section.title))}</span></div>
        <span class="eyebrow light">${esc(L(section.eyebrow)||'KÄMIRAN')}</span>
        <h1>${esc(L(section.title))}</h1>
        ${L(section.subtitle) ? `<p>${esc(L(section.subtitle))}</p>` : ''}${buttons(section.buttons)}
      </div>
    </section>`;
  }

  function itemCard(item, index = 0, context = 'default') {
    const tone = item.accent || ['petrol','apricot','deep'][index % 3];
    const visual = item.image ? `<div class="feature-visual">${imageTag(item, '/img/external/v64/safety-inspection.jpg')}<span class="feature-visual-shade"></span></div>` : '';
    return `<article class="feature-card feature-card--${esc(context)} feature-card--${esc(tone)} ${item.image ? 'has-visual' : ''}">
      ${visual}
      <div class="feature-card-body">
        <div class="feature-icon">${iconAsset(item.icon, 'shield')}</div>
        <h3>${esc(L(item.title))}</h3>
        <p>${esc(L(item.text))}</p>
        ${item.href ? `<a class="text-link" href="${esc(item.href)}" data-link>${esc(L(item.linkLabel)||t('details'))}${icon('arrow')}</a>` : ''}
      </div>
    </article>`;
  }

  function categoryCard(category) {
    return `<a class="category-card-premium" href="/catalog?category=${encodeURIComponent(category.id)}" data-link>
      <div class="category-media">${imageTag(category, '/img/categories/general-safety.jpg')}</div>
      <div class="category-overlay"></div>
      <div class="category-content">
        <div class="category-icon-premium">${iconAsset(category.icon, 'shield')}</div>
        <h3>${esc(L(category.title))}</h3>
        <p>${esc(L(category.description))}</p>
        <span class="category-link">${t('details')}${icon('arrow')}</span>
      </div>
    </a>`;
  }

  function courseCard(course) {
    const category = categoryOf(course);
    return `<article class="course-card-premium">
      <a class="course-media" href="/courses/${encodeURIComponent(course.id)}" data-link>
        ${imageTag(course, '/img/courses/c01-industrial-safety.jpg')}
        <span class="course-code">${esc(course.code || '')}</span>
        ${course.popular ? `<span class="course-featured">${t('featured')}</span>` : ''}
      </a>
      <div class="course-content">
        <div class="course-category-line">${category ? iconAsset(category.icon, 'shield') : icon('shield')}<span>${esc(category ? L(category.title) : 'KÄMIRAN')}</span></div>
        <h3><a href="/courses/${encodeURIComponent(course.id)}" data-link>${esc(L(course.title))}</a></h3>
        <p>${esc(L(course.summary))}</p>
        <div class="course-data">
          <span>${icon('clock')}${esc(course.durationHours || '—')} ${t('hours')}</span>
          <span>${icon('globe')}TM / RU / EN</span>
        </div>
        <div class="course-card-footer">
          <span>${icon('award')}${t('certificate')}</span>
          <a href="/courses/${encodeURIComponent(course.id)}" data-link aria-label="${esc(t('details'))}">${icon('arrow')}</a>
        </div>
      </div>
    </article>`;
  }

  // v67 page composition: public and preview use the same section renderer.
  const et=(tm,ru,en)=>({tm,ru,en}[S.lang]||en);
  const studioPreview=()=>S.query.get('preview')==='draft'&&S.user?.permissions?.fullCms===true;
  const canMaterials=()=>S.cms?.permissions?.materials===true;
  function businessForm(section){
    return `<section class="section section-soft"><div class="container narrow">${sectionHeading(section)}<form class="contact-form-premium form-grid business-enquiry" data-department="${esc(section.department||'tenders')}"><div class="form-group"><label>${t('name')} *</label><input name="name" required maxlength="200" value="${esc(S.user?.name||'')}" autocomplete="name"></div><div class="form-group"><label>${t('email')} *</label><input name="email" type="email" required value="${esc(S.user?.email||'')}" autocomplete="email"></div><div class="form-group"><label>${t('companyName')}</label><input name="company" maxlength="200"></div><div class="form-group"><label>${t('phone')}</label><input name="phone" type="tel" maxlength="100"></div><div class="form-group full"><label>${t('message')} *</label><textarea name="message" required maxlength="5000" rows="5"></textarea></div><button class="btn btn-accent" type="submit">${t('send')}</button><div class="full business-response" role="status"></div></form></div></section>`;
  }
  function bindBusinessForms(){document.querySelectorAll('.business-enquiry').forEach(form=>form.addEventListener('submit',async event=>{event.preventDefault();const button=form.querySelector('button'),box=form.querySelector('.business-response');button.disabled=true;try{const result=await api('/api/business-requests',{method:'POST',body:JSON.stringify({...Object.fromEntries(new FormData(form)),department:form.dataset.department})});box.textContent=et('Ýüz tutma saklandy: ','Заявка сохранена: ','Enquiry saved: ')+result.id;form.reset();}catch(error){box.textContent=error.message;}finally{button.disabled=false;}}));}
  function renderSection(section){
    if(!section||(section.enabled===false&&!studioPreview()))return '';
    let html='';
    if(section.type==='builtin'){
      const native={catalog,materials,tests,certificates,company,news,contacts}[section.component||section.page];
      if(!native)return '';
      const originalSettings=S.cms.settings; if(section.data?.contacts)S.cms.settings={...originalSettings,contacts:section.data.contacts};S.managedRender=true;try{html=native();}finally{S.managedRender=false;S.cms.settings=originalSettings;}
      const temp=document.createElement('template');temp.innerHTML=html;const main=temp.content.querySelector('main');html=section.componentIndex!==undefined?(main?.children[section.componentIndex]?.outerHTML||''):(main?.innerHTML||'');
    }else if(section.type==='pageHero')html=renderPageHero(section);
    else if(section.type==='requestForm')html=businessForm(section);
    else html=renderNativeSection(section);
    const temp=document.createElement('template');temp.innerHTML=html;
    const node=temp.content.firstElementChild;if(!node)return html;
    node.dataset.sectionId=section.id||'';if(section.id&&!node.id)node.id=section.id;
    if(section.type==='builtin'){
      const title=node.querySelector('h1,h2');if(title&&L(section.title))title.textContent=L(section.title);
      const para=title?.parentElement?.querySelector('p');if(para&&L(section.subtitle))para.textContent=L(section.subtitle);

    }
    if(L(section.body) && L(section.body)!==L(section.subtitle) && !['hero','cards','grid','resources','split','html','video'].includes(section.type)){
      const para=document.createElement('p');para.className='cms-section-body';para.textContent=L(section.body);const anchor=node.querySelector('.section-heading,h1,h2');if(anchor)anchor.insertAdjacentElement('afterend',para);else(node.querySelector('.container')||node).appendChild(para);
    }
    if(section.image&&!['hero','pageHero','split'].includes(section.type)){
      const block=document.createElement('div');block.className='cms-section-photo';block.innerHTML=imageTag(section,'');const target=node.querySelector('.container')||node;const head=target.querySelector('.section-heading');if(head)head.insertAdjacentElement('afterend',block);else target.prepend(block);
    }
    window.KamiranLayout.apply(node,section.style);
    if(section.background==='petrol' && !section.style?.background)node.classList.add('cms-petrol');
    let extraTarget=node.querySelector('.container')||node;
    if(section.type==='hero'&&(section.attachments?.length||section.videos?.length||section.items?.length)){extraTarget=document.createElement('div');extraTarget.className='container cms-section-extras';node.appendChild(extraTarget);}
    if(Array.isArray(section.attachments)&&section.attachments.length){
      const target=extraTarget;
      target.insertAdjacentHTML('beforeend',`<div class="cms-attachments">${section.attachments.map(a=>`<a class="cms-file-link" href="/api/studio/files/${encodeURIComponent(a.id)}" download>${icon('document')}<span>${esc(L(a.label)||a.name||t('documents'))}</span>${icon('arrow')}</a>`).join('')}</div>`);
    }
    const container=extraTarget;
    if(!['stats','cards','grid','resources','split','timeline','faq','gallery','documents'].includes(section.type)&&section.items?.length)container.insertAdjacentHTML('beforeend',`<div class="feature-grid cms-extra-cards">${section.items.map((it,i)=>itemCard(it,i)).join('')}</div>`);
    if(section.buttons?.length&&['builtin','stats','categories','timeline','faq','gallery','documents','video'].includes(section.type))container.insertAdjacentHTML('beforeend',buttons(section.buttons,'section-actions'));
    if(section.videos?.length){container.insertAdjacentHTML('beforeend',`<div class="cms-videos">${section.videos.map(v=>`<figure class="cms-video"><video controls playsinline preload="metadata" src="/api/studio/files/${encodeURIComponent(v.id)}?inline=1" ${v.poster?`poster="${esc(v.poster)}"`:''} ${v.muted?'muted':''} ${v.loop?'loop':''} aria-label="${esc(L(v.title)||v.name||'Video')}"></video>${L(v.title)?`<figcaption>${esc(L(v.title))}</figcaption>`:''}</figure>`).join('')}</div>`);}
    if(studioPreview()){node.dataset.studioTitle=L(section.title)||section.id;node.classList.add('studio-selectable');if(section.enabled===false)node.classList.add('studio-hidden-preview');}
    return temp.innerHTML;
  }
  function managedPage(page){
    const item=(S.cms.pages||[]).find(p=>p.id===page);if(!item)return notFound();
    if(page==='materials'&&!canMaterials())return header()+`<main class="section"><div class="container narrow content-card"><h1>${et('Okuw materiallary','Учебные материалы','Learning materials')}</h1><p>${et('Materiallar diňe tassyklanan maksatnamalar üçin açylýar.','Материалы доступны после одобрения обучения по конкретной программе.','Materials become available after programme approval.')}</p><a class="btn btn-primary" data-link href="${S.user?'/dashboard':'/login'}">${S.user?t('dashboard'):t('signIn')}</a></div></main>`+footer();
    if(page==='tests'&&!canTests())return restrictedTests();
    const list=(S.cms.sections||[]).filter(s=>s.page===page&&(s.enabled!==false||studioPreview())).sort((a,b)=>(a.order||0)-(b.order||0));
    return header()+`<main data-managed-page="${esc(page)}">${list.map(renderSection).join('')}</main>`+footer();
  }
  function programmePanel(){
    if(!S.user)return '';
    const rows=S.user.programmeAccess||[];
    return `<section class="content-card programme-access-panel"><h2>${et('Meniň maksatnamalarym','Мои программы','My programmes')}</h2><p>${et('Her maksatnama üçin administratoryň tassyklamasy gerek.','Каждая программа открывается отдельно после одобрения администратором.','Each programme requires a separate administrator approval.')}</p>${rows.map(r=>`<div class="access-programme"><strong>${esc(L(courseById(r.courseId)?.title)||r.courseId)}</strong><span class="status">${esc(({approved:et('Tassyklanan','Одобрено','Approved'),pending:et('Garaşylýar','Ожидает решения','Pending'),revoked:et('Ýatyrylan','Доступ отозван','Revoked'),rejected:et('Ret edilen','Отклонено','Rejected')})[r.status]||r.status)}</span></div>`).join('')}<div id="programmeRequests"></div><div class="hero-actions"><a class="btn btn-primary" href="/catalog" data-link>${t('catalog')}</a>${canMaterials()?`<a class="btn btn-secondary" href="/materials" data-link>${t('materials')}</a>`:''}</div></section>`;
  }
  async function bindProgrammePanel(){const box=document.getElementById('programmeRequests');if(!box)return;try{const data=await api('/api/my/programmes');box.innerHTML=data.requests.filter(r=>r.approval==='pending').map(r=>`<p>${esc(L(courseById(r.courseId)?.title)||r.courseId)} — ${et('Arza garaşylýar','Заявка ожидает одобрения','Application pending approval')}</p>`).join('');}catch{box.textContent='';}}

  function renderNativeSection(section) {
    if (!section || (section.enabled === false&&!studioPreview())) return '';
    const type = section.type;
    if(type==='video')return `<section class="section section-white"><div class="container">${sectionHeading(section)}${L(section.body)?`<p class="cms-section-body">${esc(L(section.body))}</p>`:''}</div></section>`;
    if (type === 'hero') return heroSlider(section);
    if (type === 'stats') {
      return `<section class="stats-section premium-stats"><div class="container">${sectionHeading(section)}<div class="stats-panel">${(section.items || []).map((item, index) => `<div class="stat"><span class="stat-index">0${index + 1}</span><strong>${esc(item.value)}</strong><span>${esc(L(item.label || item.title))}</span></div>`).join('')}</div></div></section>`;
    }
    if (type === 'cards' || type === 'grid' || type === 'resources') {
      const context = section.id === 'home_resources' ? 'resource' : section.id === 'home_advantages' ? 'advantage' : 'default';
      return `<section class="section section-${esc(section.id || type)} ${section.background === 'soft' || type === 'resources' ? 'section-soft' : 'section-white'}"><div class="container">${sectionHeading(section)}${L(section.body)&&L(section.body)!==L(section.subtitle)?`<p class="cms-section-body">${esc(L(section.body))}</p>`:''}<div class="feature-grid feature-grid--${context}">${(section.items || []).map((item,index) => itemCard(item,index,context)).join('')}</div>${buttons(section.buttons, 'section-actions')}</div></section>`;
    }
    if (type === 'categories') {
      const categories = (S.cms.categories || []).filter(category => category.enabled !== false);
      return `<section class="section section-deep"><div class="container">${sectionHeading(section, true)}<div class="category-grid-premium">${categories.map(categoryCard).join('')}</div></div></section>`;
    }
    if (type === 'programs') {
      let courses = (S.cms.courses || []).filter(course => course.enabled !== false);
      const popular = courses.filter(course => course.popular);
      courses = (popular.length ? popular : courses).slice(0, Number(section.limit || 6));
      return `<section class="section section-white"><div class="container">${sectionHeading(section)}<div class="course-grid">${courses.map(courseCard).join('')}</div>${buttons(section.buttons, 'section-actions')}</div></section>`;
    }
    if (type === 'split') {
      return `<section class="section split-showcase"><div class="container premium-split">
        <div class="premium-split-media">${imageTag(section, '/img/company-v61/industrial-training.jpg')}${section.showTrainingBadges===true?`<div class="split-badge"><strong>HSE</strong><span>TM / RU / EN</span></div>`:''}</div>
        <div class="premium-split-copy"><span class="eyebrow">KÄMIRAN</span><h2>${esc(L(section.title))}</h2>${L(section.subtitle) ? `<h3>${esc(L(section.subtitle))}</h3>` : ''}<p>${esc(L(section.body))}</p>
          ${section.items?.length?`<div class="split-points">${section.items.map(it=>`<span>${icon('check')}${esc(L(it.title)||L(it.text))}</span>`).join('')}</div>`:''}${buttons(section.buttons)}
        </div>
      </div></section>`;
    }
    if (type === 'timeline') {
      return `<section class="section section-soft process-section"><div class="container">${sectionHeading(section)}<div class="process-grid">${(section.items || []).map((item, index) => `<article class="process-card"><span class="process-number">${String(index + 1).padStart(2,'0')}</span><div class="process-line"></div><h3>${esc(L(item.title).replace(/^\d+[.)]?\s*/,''))}</h3><p>${esc(L(item.text))}</p></article>`).join('')}</div></div></section>`;
    }
    if (type === 'certificate') {
      return `<section class="section certificate-promo"><div class="container"><div class="certificate-promo-panel certificate-promo-panel--v64">
        <div class="certificate-promo-copy"><span class="eyebrow light">KÄMIRAN · ${t('certificate')}</span><h2>${esc(L(section.title))}</h2><p>${esc(L(section.subtitle))}</p><div class="certificate-proof-points"><span>${icon('shield')}${t('verified')}</span><span>${icon('award')}№ 0000000</span><span>${icon('globe')}TM / RU / EN</span></div>${buttons(section.buttons)}</div>
        <div class="certificate-promo-document">${certificateMockup(true)}</div>
      </div></div></section>`;
    }
    if (type === 'cta') {
      return `<section class="section cta-section"><div class="container"><div class="cta-panel premium-cta"><div><span class="eyebrow light">KÄMIRAN</span><h2>${esc(L(section.title))}</h2><p>${esc(L(section.subtitle) || L(section.body))}</p></div>${buttons(section.buttons)}</div></div></section>`;
    }
    if (type === 'faq') {
      return `<section class="section section-white"><div class="container">${sectionHeading(section)}<div class="faq-grid">${(section.items || []).map(item => `<details class="faq-item"><summary>${esc(L(item.title))}<span>+</span></summary><p>${esc(L(item.text))}</p></details>`).join('')}</div></div></section>`;
    }
    if (type === 'gallery') {
      return `<section class="section"><div class="container">${sectionHeading(section)}<div class="gallery-grid">${(section.items || []).map(item => `<article class="gallery-card">${imageTag(item, '/img/company-v61/industrial-training.jpg')}<div><h3>${esc(L(item.title))}</h3><p>${esc(L(item.text))}</p></div></article>`).join('')}</div></div></section>`;
    }
    if (type === 'documents') {
      return `<section class="section section-soft"><div class="container">${sectionHeading(section)}<div class="feature-grid">${(section.items || []).map((it,i)=>itemCard(it,i)).join('')}</div></div></section>`;
    }
    if (type === 'contacts') {
      const contacts = S.cms.settings?.contacts || {};
      return `<section class="section"><div class="container">${sectionHeading(section)}<div class="contact-quick-grid"><div>${icon('phone')}<h3>${t('phone')}</h3>${(contacts.phones || []).map(value => `<a href="tel:${esc(String(value).replace(/\s/g,''))}">${esc(value)}</a>`).join('')}</div><div>${icon('mail')}<h3>${t('email')}</h3>${(contacts.emails || []).map(value => `<a href="mailto:${esc(value)}">${esc(value)}</a>`).join('')}</div><div>${icon('pin')}<h3>${t('address')}</h3><p>${esc(L(contacts.address))}</p></div></div>${buttons(section.buttons)}</div></section>`;
    }
    if (type === 'html') return `<section class="section"><div class="container"><div class="rich-content"><h2>${esc(L(section.title))}</h2>${L(section.subtitle)?`<p>${esc(L(section.subtitle))}</p>`:""}${L(section.body)}</div></div></section>`;
    return '';
  }

  const extraSections = page => S.managedRender ? '' : (S.cms.sections || []).filter(item => item.page === page && item.type !== 'pageHero' && item.enabled !== false).sort((a,b) => Number(a.order || 0) - Number(b.order || 0)).map(renderSection).join('');
  function home() {
    const sections = (S.cms.sections || []).filter(item => item.page === 'home' && (item.enabled !== false||studioPreview())).sort((a,b) => Number(a.order || 0) - Number(b.order || 0));
    return header() + `<main>${sections.map(renderSection).join('')}</main>` + footer();
  }

  function catalog() {
    const categories = S.cms.categories || [];
    return header() + `<main>${pageHero('catalog')}${extraSections('catalog')}
      <section class="section catalog-section"><div class="container">
        <div class="catalog-intro"><div><span class="eyebrow">KÄMIRAN</span><h2>${t('catalog')}</h2><p>${esc(L(S.cms.settings?.trustNote))}</p></div><div class="catalog-total"><strong>18</strong><span>${t('programme')}</span></div></div>
        <div class="filter-panel">
          <label class="search-field">${icon('search')}<input id="catalogSearch" placeholder="${esc(t('search'))}…"></label>
          <label class="filter-select">${icon('layers')}<select id="catalogCategory"><option value="">${t('allCategories')}</option>${categories.map(category => `<option value="${esc(category.id)}">${esc(L(category.title))}</option>`).join('')}</select></label>
          <label class="filter-select">${icon('clock')}<select id="catalogHours"><option value="">${t('allHours')}</option><option value="70">≤ 70 ${t('hours')}</option><option value="71">≥ 71 ${t('hours')}</option></select></label>
          <span id="catalogCount" class="result-count"></span>
        </div>
        <div id="catalogGrid" class="course-grid"></div>
      </div></section>
    </main>` + footer();
  }

  function bindCatalog() {
    const grid = document.getElementById('catalogGrid');
    if (!grid) return;
    const search = document.getElementById('catalogSearch');
    const category = document.getElementById('catalogCategory');
    const hours = document.getElementById('catalogHours');
    const count = document.getElementById('catalogCount');
    if (S.query.get('category')) category.value = S.query.get('category');
    const draw = () => {
      const query = search.value.trim().toLowerCase();
      const list = (S.cms.courses || []).filter(course => course.enabled !== false)
        .filter(course => !category.value || course.category === category.value)
        .filter(course => !query || [course.code,L(course.title),L(course.summary)].join(' ').toLowerCase().includes(query))
        .filter(course => !hours.value || (hours.value === '70' ? Number(course.durationHours) <= 70 : Number(course.durationHours) >= 71));
      count.textContent = `${list.length} ${t('results')}`;
      grid.innerHTML = list.length ? list.map(courseCard).join('') : `<div class="empty-state">${icon('search')}<h3>${t('noResults')}</h3></div>`;
      bindLinks();
    };
    [search,category,hours].forEach(element => element.addEventListener(element === search ? 'input' : 'change', draw));
    draw();
  }

  const materialFile = (material, lang = S.lang) => material.fileUrls?.[lang] || material.fileUrl || '';
  function materialCard(material, lang = S.lang) {
    const course = courseFor(material);
    const url = materialFile(material, lang);
    return `<article class="material-card">
      <div class="material-media">${imageTag({...material,imageAlt:material.imageAlt || material.title}, '/img/materials/material-general.jpg')}<span>${esc(material.format || 'FILE')}</span></div>
      <div class="material-content">
        <div class="material-course">${esc(material.courseCode || course?.code || 'KÄMIRAN')} ${course ? `· ${esc(L(categoryOf(course)?.title))}` : ''}</div>
        <h3>${esc(L(material.title, lang))}</h3>
        <p>${esc(L(material.description, lang) || L(course?.summary, lang) || '')}</p>
        <div class="material-footer"><span>${icon('file')}${esc(material.format || 'FILE')}</span>${url ? `<a class="material-open" href="${esc(url)}" target="_blank" rel="noopener">${t('open')}${icon('external')}</a>` : `<span class="material-unavailable">—</span>`}</div>
      </div>
    </article>`;
  }
  function materialRow(material) { return materialCard(material, S.lang); }

  function courseDetail(id) {
    const course = courseById(id);
    if (!course || course.enabled === false) return notFound();
    const category = categoryOf(course);
    const materials = (S.cms.materials || []).filter(item => item.enabled !== false && ((item.courseIds || []).includes(course.id) || item.courseId === course.id || item.courseCode === course.code));
    const tests = (S.cms.tests || []).filter(item => item.enabled !== false && (!Array.isArray(item.availableLanguages) || item.availableLanguages.includes(S.lang)) && ((item.courseIds || []).includes(course.id) || item.courseId === course.id || item.courseCode === course.code));
    const modules = Array.isArray(course.modules?.[S.lang]) ? course.modules[S.lang] : Array.isArray(course.modules?.tm) ? course.modules.tm : [];
    const outcomes = Array.isArray(course.outcomes?.[S.lang]) ? course.outcomes[S.lang] : Array.isArray(course.outcomes?.tm) ? course.outcomes.tm : [];
    return header() + `<main>
      <section class="course-hero-premium">
        <div class="course-hero-bg">${imageTag(course, '/img/courses/c01-industrial-safety.jpg', '', true)}</div><div class="course-hero-overlay"></div>
        <div class="container course-hero-inner">
          <div class="course-hero-copy">
            <a class="back-link" href="/catalog" data-link>← ${t('catalog')}</a>
            <div class="course-title-meta"><span>${esc(course.code || '')}</span>${category ? `<span>${iconAsset(category.icon, 'shield')}${esc(L(category.title))}</span>` : ''}</div>
            <h1>${esc(L(course.title))}</h1>
            <p>${esc(L(course.summary))}</p>
            <div class="course-hero-actions"><a class="btn btn-accent" href="/contacts?course=${encodeURIComponent(course.id)}" data-link>${t('request')}${icon('arrow')}</a><a class="btn btn-ghost" href="#course-content">${t('courseContents')}</a></div>
          </div>
          <div class="course-fact-panel">
            <div>${icon('clock')}<span>${t('duration')}</span><strong>${esc(course.durationHours || '—')} ${t('hours')}</strong></div>
            <div>${icon('globe')}<span>${t('languages')}</span><strong>TM · RU · EN</strong></div>
            <div>${icon('building')}<span>${t('trainingFormat')}</span><strong>${esc(L(course.format))}</strong></div>
            <div>${icon('award')}<span>${t('certificate')}</span><strong>${t('included')}</strong></div>
          </div>
        </div>
      </section>
      <section class="section course-content-section" id="course-content"><div class="container course-layout">
        <div class="course-main-content">
          <article class="course-block course-overview"><div class="course-block-icon">${icon('user')}</div><div><span class="eyebrow">${t('overview')}</span><h2>${t('audience')}</h2><p>${esc(L(course.audience))}</p></div></article>
          <article class="course-block"><div class="course-block-head"><span class="eyebrow">KÄMIRAN</span><h2>${t('outcomes')}</h2></div><ul class="outcome-grid">${outcomes.map(item => `<li>${icon('check')}<span>${esc(item)}</span></li>`).join('')}</ul></article>
          <article class="course-block modules-block"><div class="course-block-head"><span class="eyebrow">${course.code}</span><h2>${t('modules')}</h2></div><div class="module-timeline">${modules.map((item,index) => `<div class="module-row"><span>${String(index + 1).padStart(2,'0')}</span><div><h3>${esc(item)}</h3><p>${t('knowledgeCheck')} · ${t('materials')}</p></div></div>`).join('')}</div></article>
          ${materials.length ? `<article class="course-block"><div class="course-block-head row"><div><span class="eyebrow">${course.code}</span><h2>${t('relatedMaterials')}</h2></div><a class="text-link" href="/materials?course=${encodeURIComponent(course.id)}" data-link>${t('viewAll')}${icon('arrow')}</a></div><div class="material-grid compact">${materials.slice(0,4).map(materialRow).join('')}</div></article>` : ''}
          ${tests.length ? `<article class="course-block"><div class="course-block-head"><span class="eyebrow">${course.code}</span><h2>${t('relatedTests')}</h2></div><div class="test-grid">${tests.slice(0,4).map(testCard).join('')}</div></article>` : ''}
        </div>
        <aside class="course-sidebar"><div class="course-request-card"><div class="request-card-icon">${iconAsset('/img/icons/request.svg')}</div><span class="eyebrow">KÄMIRAN</span><h3>${t('requestConsultation')}</h3><p>${esc(L(S.cms.settings?.deliveryText))}</p><ul><li>${icon('check')}${t('classroom')}</li><li>${icon('check')}${t('corporate')}</li><li>${icon('check')}${t('onsite')}</li></ul><a class="btn btn-accent" href="/contacts?course=${encodeURIComponent(course.id)}" data-link>${t('request')}${icon('arrow')}</a><a class="course-phone" href="tel:${esc(String(S.cms.settings?.contacts?.phones?.[0] || '').replace(/\s/g,''))}">${icon('phone')}${esc(S.cms.settings?.contacts?.phones?.[0] || '')}</a></div></aside>
      </div></section>
    </main>` + footer();
  }

  function materials() {
    const formats = [...new Set((S.cms.materials || []).map(item => item.format).filter(Boolean))].sort();
    return header() + `<main>${pageHero('materials')}${extraSections('materials')}
      <section class="section materials-section"><div class="container">
        <div class="resource-summary"><div><span class="eyebrow">KÄMIRAN</span><h2>${t('relatedMaterials')}</h2><p>${t('libraryLead')}</p></div><div><strong>${(S.cms.materials || []).length}</strong><span>${t('materials')}</span></div></div>
        <div class="filter-panel resource-filters">
          <label class="search-field">${icon('search')}<input id="materialSearch" placeholder="${esc(t('search'))}…"></label>
          <label class="filter-select">${icon('book')}<select id="materialCourse"><option value="">${t('allProgrammes')}</option>${(S.cms.courses || []).filter(course=>(S.cms.materials||[]).some(m=>m.courseId===course.id||m.courseIds?.includes(course.id))).map(course => `<option value="${esc(course.id)}">${esc(course.code)} — ${esc(L(course.title))}</option>`).join('')}</select></label>
          <label class="filter-select">${icon('file')}<select id="materialFormat"><option value="">${t('allFormats')}</option>${formats.map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join('')}</select></label>
          <label class="filter-select">${icon('globe')}<select id="materialLang"><option value="tm">TM</option><option value="ru">RU</option><option value="en">EN</option></select></label>
          <span id="materialCount" class="result-count"></span>
        </div>
        <div id="materialGrid" class="material-grid"></div>
      </div></section>
    </main>` + footer();
  }

  function bindMaterials() {
    const grid = document.getElementById('materialGrid');
    if (!grid) return;
    const search = document.getElementById('materialSearch');
    const course = document.getElementById('materialCourse');
    const format = document.getElementById('materialFormat');
    const language = document.getElementById('materialLang');
    const count = document.getElementById('materialCount');
    language.value = S.lang;
    if (S.query.get('course')) course.value = S.query.get('course');
    const draw = () => {
      const query = search.value.trim().toLowerCase();
      const lang = language.value;
      const list = (S.cms.materials || []).filter(item => item.enabled !== false)
        .filter(item => !course.value || (item.courseIds || []).includes(course.value) || item.courseId === course.value)
        .filter(item => !format.value || item.format === format.value)
        .filter(item => !query || [L(item.title,lang),L(item.description,lang),item.format,item.courseCode].join(' ').toLowerCase().includes(query))
        .filter(item => !lang || !item.fileUrls || Boolean(item.fileUrls[lang] || item.fileUrl));
      count.textContent = `${list.length} ${t('results')}`;
      grid.innerHTML = list.length ? list.map(item => materialCard(item, lang)).join('') : `<div class="empty-state">${icon('search')}<h3>${t('noResults')}</h3></div>`;
    };
    [search,course,format,language].forEach(element => element.addEventListener(element === search ? 'input' : 'change', draw));
    draw();
  }

  function testCard(test) {
    const course = courseFor(test);
    const number = (test.questions || []).length;
    const visual = {...(course || {}),...test,image:test.image || course?.image,imageAlt:test.imageAlt || course?.imageAlt};
    return `<article class="test-card-premium photo-test-card">
      <a class="test-card-media" href="/tests/${encodeURIComponent(test.id)}" data-link>${imageTag(visual,'/img/external/v64/safety-inspection.jpg','test-cover')}<span class="test-kind ${test.kind === 'practice' ? 'practice' : ''}">${test.kind === 'practice' ? t('practiceTest') : t('finalTest')}</span><span class="test-course-code">${esc(test.courseCode || course?.code || '')}</span></a>
      <div class="test-card-body"><h3><a href="/tests/${encodeURIComponent(test.id)}" data-link>${esc(L(test.title))}</a></h3><p>${esc(L(test.description))}</p><div class="test-card-meta"><span>${icon('layers')}${esc(test.courseCode || course?.code || '')}</span><span>${icon('check')}${number} ${t('questions')}</span></div><a class="text-link test-card-cta" href="/tests/${encodeURIComponent(test.id)}" data-link>${t('takeTest')}${icon('arrow')}</a></div>
    </article>`;
  }

  function tests() {
    if(!canTests())return restrictedTests();
    return header() + `<main>${pageHero('tests')}${extraSections('tests')}
      <section class="section tests-section"><div class="container">
        <div class="resource-summary"><div><span class="eyebrow">KÄMIRAN</span><h2>${t('tests')}</h2><p>${t('testsLead')}</p></div><div><strong>${(S.cms.tests || []).filter(item => !item.availableLanguages || item.availableLanguages.includes(S.lang)).length}</strong><span>${t('knowledgeCheck')}</span></div></div>
        <div class="filter-panel">
          <label class="search-field">${icon('search')}<input id="testSearch" placeholder="${esc(t('search'))}…"></label>
          <label class="filter-select">${icon('book')}<select id="testCourse"><option value="">${t('allProgrammes')}</option>${(S.cms.courses || []).map(course => `<option value="${esc(course.id)}">${esc(course.code)} — ${esc(L(course.title))}</option>`).join('')}</select></label>
          <label class="filter-select">${icon('filter')}<select id="testKind"><option value="">${t('allFormats')}</option><option value="final">${t('finalTest')}</option><option value="practice">${t('practiceTest')}</option></select></label>
          <span id="testCount" class="result-count"></span>
        </div>
        <div id="testGrid" class="test-grid"></div>
      </div></section>
    </main>` + footer();
  }

  function bindTests() {
    const grid = document.getElementById('testGrid');
    if (!grid) return;
    const search = document.getElementById('testSearch');
    const course = document.getElementById('testCourse');
    const kind = document.getElementById('testKind');
    const count = document.getElementById('testCount');
    const draw = () => {
      const query = search.value.trim().toLowerCase();
      const list = (S.cms.tests || []).filter(item => item.enabled !== false)
        .filter(item => !Array.isArray(item.availableLanguages) || item.availableLanguages.includes(S.lang))
        .filter(item => !course.value || (item.courseIds || []).includes(course.value) || item.courseId === course.value)
        .filter(item => !kind.value || item.kind === kind.value)
        .filter(item => !query || [L(item.title),L(item.description),item.courseCode].join(' ').toLowerCase().includes(query));
      count.textContent = `${list.length} ${t('results')}`;
      grid.innerHTML = list.length ? list.map(testCard).join('') : `<div class="empty-state">${icon('search')}<h3>${t('noResults')}</h3></div>`;
      bindLinks();
    };
    [search,course,kind].forEach(element => element.addEventListener(element === search ? 'input' : 'change', draw));
    draw();
  }

  function testDetail(id) {
    if(!canTests())return restrictedTests();
    const test = (S.cms.tests || []).find(item => item.id === id && item.enabled !== false);
    if (!test) return notFound();
    if (Array.isArray(test.availableLanguages) && !test.availableLanguages.includes(S.lang)) {
      const text = S.lang === 'tm' ? 'Bu testiň saýlanan dilindäki mazmuny entek tassyklanmady.' : S.lang === 'ru' ? 'Содержание этого теста на выбранном языке пока не прошло проверку.' : 'The content of this test has not yet been verified in the selected language.';
      return header() + `<main><section class="section section-soft"><div class="container narrow"><div class="course-block"><h1>${esc(L(test.title))}</h1><p>${esc(text)}</p><a class="btn btn-primary" href="/tests" data-link>← ${t('backTests')}</a></div></div></section></main>` + footer();
    }
    const course = courseFor(test);
    const image = test.image || course?.image || '/img/external/v64/safety-inspection.jpg';
    const alt = L(test.imageAlt) || L(course?.imageAlt) || L(test.title);
    return header() + `<main><section class="test-detail-hero photo-detail-hero"><img src="${esc(image)}" alt="${esc(alt)}" style="object-position:${esc(test.imagePosition || course?.imagePosition || 'center')}"><div class="photo-detail-shade"></div><div class="container narrow photo-detail-copy"><a class="back-link" href="/tests" data-link>← ${t('backTests')}</a><span class="test-kind ${test.kind === 'practice' ? 'practice' : ''}">${test.kind === 'practice' ? t('practiceTest') : t('finalTest')}</span><h1>${esc(L(test.title))}</h1><p>${esc(L(test.description))}</p>${course ? `<div class="test-course-line">${esc(course.code)} · ${esc(L(course.title))}</div>` : ''}</div></section><section class="section"><div class="container narrow">
      ${!S.user ? `<div class="auth-required-panel">${icon('user')}<div><h2>${t('authRequired')}</h2><p>${t('terms')}</p><a class="btn btn-primary" href="/login" data-link>${t('signIn')}${icon('arrow')}</a></div></div>` : `<form id="testForm" class="test-form">${(test.questions || []).map((question,index) => {const options = question.options || question.answers || [];return `<article class="test-question"><div class="question-head"><span>${String(index + 1).padStart(2,'0')}</span><h3>${esc(L(question.text || question.q || question.question))}</h3></div><div class="test-options">${options.map((option,optionIndex) => `<label><input type="radio" name="q${index}" value="${optionIndex}"><span>${String.fromCharCode(65 + optionIndex)}</span><b>${esc(L(option.text || option))}</b></label>`).join('')}</div></article>`;}).join('')}<button class="btn btn-accent submit-test" type="submit">${t('submitTest')}${icon('arrow')}</button></form><div id="testResult"></div>`}
    </div></section></main>` + footer();
  }

  function bindTestForm(testId) {
    const form = document.getElementById('testForm');
    if (!form) return;
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const test = (S.cms.tests || []).find(item => item.id === testId);
      const answers = (test.questions || []).map((_,index) => {
        const input = form.querySelector(`[name=q${index}]:checked`);
        return input ? Number(input.value) : -1;
      });
      const button = form.querySelector('button[type=submit]');
      button.disabled = true;
      try {
        const response = await api('/api/test/submit',{method:'POST',body:JSON.stringify({testId,answers})});
        const result = response.result || {};
        const box = document.getElementById('testResult');
        box.innerHTML = `<div class="test-result-card"><div class="score-ring" style="--score:${Number(result.score || 0)}%"><strong>${Number(result.score || 0)}%</strong></div><div><span class="eyebrow">KÄMIRAN</span><h2>${result.passed ? t('passed') : t('failed')}</h2><p>${t('score')}: ${result.correct}/${result.total}</p></div></div>`;
        box.scrollIntoView({behavior:'smooth'});
        await refreshUserCms();
      } catch (error) { toast(error.message,'error'); }
      finally { button.disabled = false; }
    });
  }

  function certificates() {
    const settings = S.cms.settings || {};
    const steps = settings.certificateSteps || [];
    return header() + `<main>${pageHero('certificates')}${extraSections('certificates')}
      <section class="section certificate-section certificate-section--v64"><div class="container certificate-layout certificate-layout--v64">
        <div class="certificate-info"><span class="eyebrow">KÄMIRAN</span><h2>${t('verify')}</h2><p>${esc(L(settings.certificateIntro) || t('verifyHint'))}</p><div class="certificate-steps">${steps.map((step,index) => `<div><span>${String(index + 1).padStart(2,'0')}</span><section><h3>${esc(L(step.title))}</h3><p>${esc(L(step.text))}</p></section></div>`).join('')}</div>
          <form id="verifyForm" class="verify-form"><label><span>${et('Diňleýjiniň ady we familiýasy ýa-da belgisi','Имя и фамилия ученика или номер','Learner full name or certificate number')}</span><input name="q" required minlength="3" autocomplete="off" placeholder="${et('Ady Familiýasy','Имя Фамилия','First name Last name')}"></label><button class="btn btn-accent" type="submit">${t('verify')}${icon('arrow')}</button></form><div id="verifyResult"></div>
        </div>
        <div class="certificate-stage certificate-stage--v64">${certificateMockup(false)}<div class="certificate-stage-note">${icon('shield')}<span>${t('verified')} · demo № 0000000</span></div></div>
      </div></section>
    </main>` + footer();
  }

  function bindVerify(){
    const form=document.getElementById('verifyForm');if(!form)return;
    form.addEventListener('submit',async event=>{event.preventDefault();const box=document.getElementById('verifyResult');try{
      const data=await api('/api/certificates/search?q='+encodeURIComponent(new FormData(form).get('q')));
      if(!data.found){box.innerHTML=`<div class="form-message">${t('notFoundCertificate')}</div>`;return;}
      box.innerHTML=data.certificates.map(c=>`<article class="certificate-search-result"><h3>${esc(c.holderName)}</h3><p>${esc(c.number)} · ${esc(c.issueDate)} · ${esc(L(c.courseTitle))}</p><p>${esc(c.status)}</p><a href="${esc(c.scanUrl)}" target="_blank" rel="noopener"><img src="${esc(c.scanUrl)}" alt="${esc(c.holderName)}" loading="lazy"></a></article>`).join('');
      const stage=document.querySelector('.certificate-stage');if(stage){stage.innerHTML=`<img class="certificate-selected-scan" src="${esc(data.certificates[0].scanUrl)}" alt="${esc(data.certificates[0].holderName)}">`;}
    }catch(error){box.textContent=error.message;}});
  }

  function company() {
    const settings = S.cms.settings || {};
    const stats = settings.stats || [];
    const gallery = (S.cms.gallery || []).filter(item => item.enabled !== false);
    const features = S.cms.companyFeatures || [];
    return header() + `<main>${pageHero('company')}${extraSections('company')}
      <section class="section company-intro"><div class="container premium-split company-split"><div class="premium-split-media">${imageTag({image:'/img/external/v64/teamwork-factory.jpg',imageAlt:{tm:'Önümçilikde bile işleýän hünärmenler',ru:'Команда специалистов на производстве',en:'Industrial specialist team'},imagePosition:'center'},'/img/external/v64/teamwork-factory.jpg')}<div class="split-badge"><strong>18</strong><span>${t('programme')}</span></div></div><div class="premium-split-copy"><span class="eyebrow">KÄMIRAN</span><h2>${t('aboutTitle')}</h2><p>${esc(L(settings.companyAbout) || t('aboutLead'))}</p><p>${esc(L(settings.deliveryText))}</p><div class="company-values"><span>${icon('shield')}HSE / Industrial Safety</span><span>${icon('globe')}TM / RU / EN</span><span>${icon('building')}${t('companyTraining')}</span><span>${icon('pin')}${t('onsiteTraining')}</span></div><a class="btn btn-primary" href="/contacts" data-link>${t('contactUs')}${icon('arrow')}</a></div></div></section>
      <section class="section section-soft company-photo-story"><div class="container">${sectionHeading({title:{tm:'Okuw merkezi iş ýüzünde',ru:'Учебный центр в работе',en:'The training center in action'},subtitle:{tm:'Okuw, önümçilik gurşawy, resminamalar we korporatiw taýýarlyk.',ru:'Обучение, производственная среда, документация и корпоративная подготовка.',en:'Training, industrial context, documentation and corporate preparation.'}})}<div class="company-photo-grid">${gallery.map((item,index) => `<article class="company-photo-card ${index === 0 ? 'wide' : ''}">${imageTag(item,'/img/external/v64/safety-inspection.jpg')}<div><span>${String(index+1).padStart(2,'0')}</span><h3>${esc(L(item.title))}</h3><p>${esc(L(item.description || item.text))}</p></div></article>`).join('')}</div></div></section>
      <section class="section section-deep company-stats"><div class="container">${sectionHeading({title:{tm:'Tejribe we okuw mümkinçilikleri',ru:'Опыт и учебные возможности',en:'Experience and training capabilities'},subtitle:settings.deliveryText},true)}<div class="stats-panel dark">${stats.map((item,index) => `<div class="stat"><span class="stat-index">0${index + 1}</span><strong>${esc(item.value)}</strong><span>${esc(L(item.label))}</span></div>`).join('')}</div></div></section>
      <section class="section company-capabilities"><div class="container">${sectionHeading({title:{tm:'Kärhanalar üçin doly okuw ulgamy',ru:'Полная система обучения для предприятий',en:'A complete training system for enterprises'},subtitle:settings.companyAbout})}<div class="company-capability-grid">${features.map((item,index) => `<article><span>${String(index+1).padStart(2,'0')}</span><div>${icon(index % 2 ? 'building' : 'shield')}</div><h3>${esc(L(item.title))}</h3><p>${esc(L(item.text))}</p></article>`).join('')}</div></div></section>
    </main>` + footer();
  }

  function newsCard(news, featured = false) {
    return `<article class="news-card-premium ${featured ? 'featured' : ''}"><a class="news-media" href="/news/${encodeURIComponent(news.id)}" data-link>${imageTag(news, '/img/external/v64/maintenance-inspection.jpg')}<span>${esc(L(news.category))}</span></a><div class="news-content"><div class="news-date">${icon('clock')}${esc(news.date || '')}</div><h3><a href="/news/${encodeURIComponent(news.id)}" data-link>${esc(L(news.title))}</a></h3><p>${esc(L(news.summary))}</p><div class="news-card-footer"><span>KÄMIRAN · HSE</span><a class="text-link" href="/news/${encodeURIComponent(news.id)}" data-link>${t('newsRead')}${icon('arrow')}</a></div></div></article>`;
  }

  function news() {
    const list = (S.cms.news || []).filter(item => item.enabled !== false && (canTests() || !protectedTestLink(item.href))).sort((a,b) => String(b.date || '').localeCompare(String(a.date || '')));
    return header() + `<main>${pageHero('news')}${extraSections('news')}
      <section class="section news-section"><div class="container"><div class="section-heading"><div><span class="eyebrow">KÄMIRAN</span><h2>${t('latestNews')}</h2></div><p>${esc(L(S.cms.settings?.tagline))}</p></div>${list.length ? `<div class="news-featured">${newsCard(list[0],true)}</div><div class="news-grid">${list.slice(1).map(item => newsCard(item)).join('')}</div>` : `<div class="empty-state"><h3>${t('noResults')}</h3></div>`}</div></section>
    </main>` + footer();
  }

  function newsDetail(id) {
    const article = (S.cms.news || []).find(item => item.id === id && item.enabled !== false);
    if (!article) return notFound();
    const related = (S.cms.news || []).filter(item => item.enabled !== false && item.id !== article.id).slice(0,3);
    const body = L(article.body) || L(article.summary);
    const paragraphs = body.split(/\n\s*\n/).filter(Boolean);
    return header() + `<main>
      <section class="article-hero"><div class="article-hero-media">${imageTag(article, '/img/news/industry-40.jpg','',true)}</div><div class="article-hero-overlay"></div><div class="container article-hero-inner"><a class="back-link" href="/news" data-link>← ${t('news')}</a><span class="article-category">${esc(L(article.category))}</span><h1>${esc(L(article.title))}</h1><div class="article-byline"><span>${icon('clock')}${esc(article.date || '')}</span><span>${esc(article.source || 'KÄMIRAN')}</span></div></div></section>
      <section class="section article-section"><div class="container article-layout"><article class="article-body-premium">${paragraphs.map((paragraph,index) => index === 0 ? `<p class="article-lead">${esc(paragraph)}</p>` : `<p>${esc(paragraph)}</p>`).join('')}${article.sourceUrl ? `<div class="article-source"><span>${t('source')}</span><a href="${esc(article.sourceUrl)}" target="_blank" rel="noopener">${esc(article.source || article.sourceUrl)}${icon('external')}</a></div>` : ''}</article><aside class="article-aside"><div class="course-request-card"><div class="request-card-icon">${iconAsset('/img/icons/request.svg')}</div><h3>${t('requestConsultation')}</h3><p>${esc(L(S.cms.settings?.deliveryText))}</p><a class="btn btn-accent" href="/contacts" data-link>${t('request')}${icon('arrow')}</a></div></aside></div></section>
      ${related.length ? `<section class="section section-soft"><div class="container"><div class="section-heading"><div><span class="eyebrow">KÄMIRAN</span><h2>${t('relatedNews')}</h2></div><a class="text-link" href="/news" data-link>${t('viewAll')}${icon('arrow')}</a></div><div class="news-grid">${related.map(item => newsCard(item)).join('')}</div></div></section>` : ''}
    </main>` + footer();
  }

  function contacts() {
    const settings = S.cms.settings || {};
    const contacts = settings.contacts || {};
    const selectedCourse = S.query.get('course') || '';
    const address = L(contacts.address);
    const map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
    return header() + `<main>${pageHero('contacts')}${extraSections('contacts')}
      <section class="section contact-photo-intro"><div class="container contact-photo-panel"><div class="contact-photo-media"><img src="/img/external/v64/business-meeting.jpg" alt="${esc(S.lang === 'tm' ? 'Okuw boýunça korporatiw maslahat' : S.lang === 'ru' ? 'Корпоративная консультация по обучению' : 'Corporate training consultation')}" loading="lazy"></div><div><span class="eyebrow">KÄMIRAN</span><h2>${esc(S.lang === 'tm' ? 'Okuw formatyny bilelikde kesgitläliň' : S.lang === 'ru' ? 'Согласуем подходящий формат обучения' : 'Let us coordinate the right training format')}</h2><p>${esc(t('contactLead'))}</p><div class="contact-photo-badges"><span>${icon('building')}${t('companyTraining')}</span><span>${icon('pin')}${t('onsiteTraining')}</span><span>${icon('globe')}TM / RU / EN</span></div></div></div></section>
      <section class="section contact-section"><div class="container contact-layout">
        <div class="contact-info-premium"><span class="eyebrow">KÄMIRAN</span><h2>${t('contactUs')}</h2><p>${t('contactLead')}</p><div class="contact-details">
          <div><span>${icon('phone')}</span><section><small>${t('phone')}</small>${(contacts.phones || []).map(value => `<a href="tel:${esc(String(value).replace(/\s/g,''))}">${esc(value)}</a>`).join('')}</section></div>
          <div><span>${icon('mail')}</span><section><small>${t('email')}</small>${(contacts.emails || []).map(value => `<a href="mailto:${esc(value)}">${esc(value)}</a>`).join('')}</section></div>
          <div><span>${icon('pin')}</span><section><small>${t('address')}</small><strong>${esc(address)}</strong></section></div>
        </div><a class="map-link" href="${esc(map)}" target="_blank" rel="noopener">${t('openMap')}${icon('external')}</a></div>
        <div class="form-card premium-form-card"><div class="form-card-head"><span class="eyebrow">KÄMIRAN</span><h2>${t('formTitle')}</h2></div><form id="contactForm" class="form-grid"><div class="form-group"><label>${t('name')} *</label><input name="client_name" required></div><div class="form-group"><label>${t('companyName')}</label><input name="company"></div><div class="form-group"><label>${t('phone')} *</label><input name="phone" required></div><div class="form-group"><label>${t('email')} *</label><input name="email" type="email" required></div><div class="form-group full"><label>${t('selectProgramme')}</label><select name="course"><option value="">—</option>${(S.cms.courses || []).map(course => `<option value="${esc(course.id)}" ${course.id === selectedCourse ? 'selected' : ''}>${esc(course.code)} — ${esc(L(course.title))}</option>`).join('')}</select></div><div class="form-group"><label>${t('delivery')}</label><select name="delivery"><option value="classroom">${t('classroom')}</option><option value="corporate">${t('corporate')}</option></select></div><div class="form-group"><label>${t('attachments')}</label><input name="files" type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"></div><div class="form-group full"><label>${t('message')}</label><textarea name="message"></textarea></div><div class="form-group full"><button class="btn btn-accent submit-request" type="submit">${t('send')}${icon('arrow')}</button><div id="contactMessage"></div></div></form></div>
      </div></section>
    </main>` + footer();
  }

  const fileToDataUrl = file => new Promise((resolve,reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); });
  function bindContact() {
    const form = document.getElementById('contactForm');
    if (!form) return;
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const data = new FormData(form);
      const button = form.querySelector('button[type=submit]');
      const box = document.getElementById('contactMessage');
      const files = [...form.querySelector('[name=files]').files].slice(0,3);
      button.disabled = true;
      button.innerHTML = `${esc(t('sending'))}`;
      try {
        const attachments = await Promise.all(files.map(async file => ({filename:file.name,mime_type:file.type || 'application/octet-stream',dataUrl:await fileToDataUrl(file)})));
        const courseId = String(data.get('course') || '');
        const course = courseById(courseId);
        const payload = {form_type:'training_request',client_name:data.get('client_name'),company:data.get('company'),phone:data.get('phone'),email:data.get('email'),course:course ? `${course.code} — ${L(course.title)}` : '',courseId,delivery:data.get('delivery'),message:data.get('message'),files:attachments,payload_json:{courseId,delivery:data.get('delivery'),language:S.lang}};
        const response = await api('/api/contact',{method:'POST',body:JSON.stringify(payload)});
        box.innerHTML = `<div class="form-message success">${t('requestSent')} ${esc(response.external_id || '')}</div>`;
        form.reset();
      } catch (error) { box.innerHTML = `<div class="form-message error">${esc(error.message)}</div>`; }
      finally { button.disabled = false; button.innerHTML = `${esc(t('send'))}${icon('arrow')}`; }
    });
  }

  function googleButton() {
    if (!(S.authConfig?.googleClientIdConfigured && S.authConfig?.googleClientSecretConfigured)) return `<button class="btn btn-secondary google-btn" type="button" disabled><b>G</b>${t('google')}</button>`;
    return `<a class="btn btn-secondary google-btn" href="/api/auth/google/start"><b>G</b>${t('google')}</a>`;
  }

  function authLayout(mode) {
    const register = mode === 'register';
    const forgot = mode === 'forgot';
    const reset = mode === 'reset';
    let body = '';
    if (register) body = `<span class="eyebrow">KÄMIRAN</span><h1>${t('createAccount')}</h1><p class="muted">${t('terms')}</p><form id="registerForm" class="form-grid"><div class="form-group"><label for="registerFirst">${at('firstName')} *</label><input id="registerFirst" name="firstName" required maxlength="100" autocomplete="given-name"></div><div class="form-group"><label for="registerLast">${at('lastName')} *</label><input id="registerLast" name="lastName" required maxlength="100" autocomplete="family-name"></div><div class="form-group full"><label>${t('email')} *</label><input name="email" type="email" required autocomplete="email"></div><div class="form-group full"><label>${t('password')} *</label><input name="password" type="password" minlength="8" maxlength="200" required autocomplete="new-password"><small>${at('passwordHelp')}</small></div><button class="btn btn-primary full">${t('createAccount')}</button></form><div class="divider">Google</div>${googleButton()}<div class="auth-links"><span>${t('haveAccount')}</span><a href="/login" data-link>${t('signIn')}</a></div>`;
    else if (forgot) body = `<span class="eyebrow">KÄMIRAN</span><h1>${t('resetRequest')}</h1><p class="muted">${t('resetInfo')}</p><form id="forgotForm" class="form-grid"><div class="form-group full"><label>${t('email')}</label><input name="email" type="email" required></div><button class="btn btn-primary full">${t('forgot')}</button></form><div id="authMessage"></div><div class="auth-links"><a href="/login" data-link>← ${t('signIn')}</a></div>`;
    else if (reset) body = `<span class="eyebrow">KÄMIRAN</span><h1>${t('newPassword')}</h1><form id="resetForm" class="form-grid"><div class="form-group full"><label>${t('newPassword')}</label><input name="password" type="password" minlength="8" required></div><button class="btn btn-primary full">${t('savePassword')}</button></form><div id="authMessage"></div>`;
    else body = `<span class="eyebrow">KÄMIRAN</span><h1>${t('signIn')}</h1><p class="muted">${t('terms')}</p><form id="loginForm" class="form-grid"><div class="form-group full"><label>${t('email')}</label><input name="email" type="email" required autocomplete="email"></div><div class="form-group full"><label>${t('password')}</label><input name="password" type="password" required autocomplete="current-password"></div><button class="btn btn-primary full">${t('signIn')}</button></form><div class="divider">Google</div>${googleButton()}<div class="auth-links"><a href="/forgot-password" data-link>${t('forgot')}</a><span>${t('noAccount')}</span></div><a class="btn btn-secondary auth-register-action" href="/register" data-link>${at('loginRegistration')}</a>`;
    return header() + `<main class="auth-layout-premium"><div class="auth-visual-premium" style="--auth-image:url('${esc(S.cms.settings?.authVisual || '/img/external/v64/safety-inspection.jpg')}')"><div><span>${esc(L(S.cms.settings?.heroKicker))}</span><h2>${esc(L(S.cms.settings?.heroTitle))}</h2><p>${esc(L(S.cms.settings?.heroLead))}</p><div class="auth-proof"><b>18</b><span>${t('programme')}</span><b>3</b><span>${t('languages')}</span></div></div></div><div class="auth-panel-premium"><div class="auth-card">${body}<div id="authMessageShared" role="status">${S.query.get('error')?esc(authError(S.query.get('error'))):''}</div></div></div></main>`;
  }

  function authMsg(message,error) {
    const box = document.getElementById('authMessage') || document.getElementById('authMessageShared');
    if (box) box.innerHTML = `<div class="form-message ${error ? 'error' : 'success'}">${esc(message)}</div>`;
  }
  function bindAuth() {
    const login = document.getElementById('loginForm');
    if (login) login.addEventListener('submit', async event => { event.preventDefault(); const data = new FormData(login); try { const result=await api('/api/auth/login',{method:'POST',body:JSON.stringify({email:data.get('email'),password:data.get('password')})}); await refreshUserCms(); navigate(result.redirectTo || '/dashboard'); } catch (error) { authMsg(error.message,true); } });
    const register = document.getElementById('registerForm');
    if (register) register.addEventListener('submit', async event => { event.preventDefault(); const data = new FormData(register); try { const result=await api('/api/auth/register',{method:'POST',body:JSON.stringify({firstName:data.get('firstName'),lastName:data.get('lastName'),email:data.get('email'),password:data.get('password')})}); await refreshUserCms(); navigate(result.redirectTo || '/dashboard'); } catch (error) { authMsg(error.message,true); } });
    const forgot = document.getElementById('forgotForm');
    if (forgot) forgot.addEventListener('submit', async event => { event.preventDefault(); const data = new FormData(forgot); try { const response = await api('/api/auth/forgot-password',{method:'POST',body:JSON.stringify({email:data.get('email')})}); authMsg(at(response.code || 'RECOVERY_REQUESTED'),false); } catch (error) { authMsg(error.message,true); } });
    const reset = document.getElementById('resetForm');
    if (reset) reset.addEventListener('submit', async event => { event.preventDefault(); const data = new FormData(reset); try { await api('/api/auth/reset-password',{method:'POST',body:JSON.stringify({token:S.query.get('token') || '',password:data.get('password')})}); authMsg(t('saved'),false); setTimeout(() => navigate('/login'),800); } catch (error) { authMsg(error.message,true); } });
  }

  function dashboard() {
    if(!S.user)return authLayout('login');
    const u=S.user,results=canTests()?(S.cms.testResults||[]):[];
    const security=`<section class="account-security content-card" id="account-security"><h2>${at('security')}</h2>${u.mustChangePassword?`<div class="form-message"><strong>${at('setupTitle')}</strong><p>${at('setupText')}</p></div>`:''}<form id="passwordForm" class="form-grid">${u.hasPassword?`<div class="form-group full"><label for="currentPassword">${at('currentPassword')} *</label><input id="currentPassword" name="currentPassword" type="password" autocomplete="current-password" required></div>`:''}<div class="form-group full"><label for="newPassword">${t('newPassword')} *</label><input id="newPassword" name="password" type="password" minlength="8" maxlength="200" autocomplete="new-password" required><small>${at('passwordHelp')}</small></div><button class="btn btn-primary full" type="submit">${t('savePassword')}</button><div id="securityMessage" class="full" role="status"></div></form></section>`;
    const resultsPanel=canTests()?`<section class="content-card"><h2>${t('testResults')}</h2><a class="btn btn-secondary" href="/tests" data-link>${at('staffTests')}</a>${results.map(result=>{const test=(S.cms.tests||[]).find(x=>x.id===result.testId);return `<div class="result-row-premium"><div><b>${esc(test?L(test.title):result.testId)}</b><span>${esc(result.submittedAt||'')}</span></div><strong>${Number(result.score||0)}%</strong></div>`;}).join('')}</section>`:`<section class="content-card account-welcome"><span class="eyebrow">KÄMIRAN</span><h2>${at('studentWelcome')}</h2><p>${at('studentText')}</p><div class="hero-actions"><a class="btn btn-primary" href="/catalog" data-link>${t('catalog')}</a>${canMaterials()?`<a class="btn btn-secondary" href="/materials" data-link>${t('materials')}</a>`:""}</div></section>`;
    return header()+`<main class="dashboard-page"><section class="section"><div class="container"><div class="dashboard-head"><div><span class="eyebrow">KÄMIRAN</span><h1>${t('dashboard')}</h1></div><div class="hero-actions">${canCms()?`<a class="btn btn-accent" href="/admin">${at('adminPanel')}</a>`:''}<button class="btn btn-secondary" data-action="logout">${t('logout')}</button></div></div><div class="dashboard-grid"><aside class="profile-card-premium"><div class="avatar">${u.picture?`<img src="${esc(u.picture)}" alt="${esc(u.name)}" referrerpolicy="no-referrer">`:esc((u.name||'?').slice(0,1))}</div><h2>${esc(u.name)}</h2><p>${esc(u.email)}</p><span class="status">${esc(at('role')[u.role]||u.role)}</span>${u.profileIncomplete?`<p class="form-message">${at('profileSetup')}</p>`:''}<form id="profileForm" class="form-grid"><div class="form-group full"><label for="profileFirst">${at('firstName')} *</label><input id="profileFirst" name="firstName" value="${esc(u.firstName)}" required maxlength="100" autocomplete="given-name"></div><div class="form-group full"><label for="profileLast">${at('lastName')} *</label><input id="profileLast" name="lastName" value="${esc(u.lastName)}" required maxlength="100" autocomplete="family-name"></div><div class="form-group full"><label for="profileEmail">${t('email')} *</label><input id="profileEmail" name="email" type="email" value="${esc(u.email)}" required autocomplete="email" ${!u.hasPassword?'readonly':''}></div>${u.hasPassword?`<div class="form-group full"><label for="profilePassword">${at('currentPassword')}</label><input id="profilePassword" name="currentPassword" type="password" autocomplete="current-password"><small>${at('profileEmailHelp')}</small></div>`:''}<button class="btn btn-primary full">${t('save')}</button><div id="profileMessage" class="full" role="status"></div></form>${!u.providers?.includes('google')&&S.authConfig?.googleClientIdConfigured&&!u.mustChangePassword?`<a class="btn btn-secondary google-btn" href="/api/auth/google/start?link=1">${at('linkGoogle')}</a>`:''}</aside><div class="dashboard-results">${S.user && ['admin','superadmin'].includes(S.user.role)?`<section class="content-card studio-dashboard-entry"><span class="eyebrow">KÄMIRAN CMS</span><h2>${et('Administrator otagy','Комната администратора','Administration room')}</h2><p>${S.user.mustChangePassword?et('Ilki aşakdaky howpsuzlyk bölüminde başlangyç açar sözüni çalşyň. Soňra administratiw otag we konstruktor açylar.','Сначала замените временный пароль в блоке «Безопасность» ниже. После сохранения откроются админ-комната и конструктор.','First replace the temporary password in the Security section below. After saving, the administration room and builder will open.'):et('Admin-bölümde sahypalary, bloklary, ölçegleri, tekstleri, suratlary, faýllary, menýuny we ulanyjylary dolandyryp bilersiňiz.','В админ-комнате вы сможете управлять страницами, блоками, размерами, текстами, фотографиями, файлами, меню и пользователями.','In the administration room you can manage pages, sections, sizing, text, photographs, files, navigation and users.')}</p><div class="hero-actions"><a class="btn btn-primary" href="${canCms()?'/admin':'#account-security'}">${canCms()?et('Admin otagyny açmak','Открыть админ-комнату','Open admin room'):et('Açar sözüni çalyşmak','Перейти к смене пароля','Change initial password')}</a>${canCms()?`<a class="btn btn-secondary" href="/admin?tab=builder">${et('Konstruktora geçmek','Сразу в конструктор','Go to builder')}</a>`:''}</div></section>`:''}${programmePanel()}${u.mustChangePassword?security+resultsPanel:resultsPanel+security}</div></div></div></section></main>`+footer();
  }
  function bindDashboard(){
    document.querySelector('[data-action=logout]')?.addEventListener('click',async()=>{await api('/api/auth/logout',{method:'POST',body:'{}'});await refreshUserCms();navigate('/');});
    const profile=document.getElementById('profileForm');
    profile?.addEventListener('submit',async event=>{
      event.preventDefault();const button=profile.querySelector('button');button.disabled=true;
      try{const payload=Object.fromEntries(new FormData(profile));const response=await api('/api/auth/profile',{method:'POST',body:JSON.stringify(payload)});await refreshUserCms();if(S.query.get('setup')==='1'&&!S.user.mustChangePassword){navigate(response.redirectTo||'/dashboard');return;}render({preserveScroll:true});toast(at('profileSaved'));}catch(error){document.getElementById('profileMessage').textContent=error.message;}finally{button.disabled=false;}
    });
    const pass=document.getElementById('passwordForm');
    pass?.addEventListener('submit',async event=>{
      event.preventDefault();const button=pass.querySelector('button');button.disabled=true;
      try{const response=await api('/api/auth/change-password',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(pass)))});await refreshUserCms();navigate(response.redirectTo||'/dashboard');toast(at('passwordSuccess'));}catch(error){document.getElementById('securityMessage').textContent=error.message;}finally{button.disabled=false;}
    });
  }

  function notFound() { return header() + `<main><section class="not-found-premium"><span>404</span><h1>${t('notFound')}</h1><p>KÄMIRAN</p><a class="btn btn-primary" href="/" data-link>${t('toHome')}${icon('arrow')}</a></section></main>` + footer(); }

  function route() {
    S.path = location.pathname;
    S.query = new URLSearchParams(location.search);
    if(studioPreview() && S.query.get('visual')==='1' && S.visualPageId){const p=S.cms.pages.find(x=>x.id===S.visualPageId);if(p){S.path=p.path;return managedPage(p.id);}}
    setSeo();
    if((S.cms.pages||[]).some(p=>p.path===S.path))return managedPage((S.cms.pages||[]).find(p=>p.path===S.path).id);
    if(['/','/catalog','/materials','/tests','/certificates','/company','/news','/contacts'].includes(S.path))return notFound();
    if (S.path === '/') return home();
    if (S.path === '/catalog') return catalog();
    if (S.path.startsWith('/courses/')) return courseDetail(decodeURIComponent(S.path.split('/')[2] || ''));
    if (S.path === '/materials') return materials();
    if (S.path === '/tests') return tests();
    if (S.path.startsWith('/tests/')) return testDetail(decodeURIComponent(S.path.split('/')[2] || ''));
    if (S.path === '/certificates') return certificates();
    if (S.path === '/company') return company();
    if (S.path === '/news') return news();
    if (S.path.startsWith('/news/')) return newsDetail(decodeURIComponent(S.path.split('/')[2] || ''));
    if (S.path === '/contacts') return contacts();
    if (S.path === '/login') return authLayout('login');
    if (S.path === '/register') return authLayout('register');
    if (S.path === '/forgot-password') return authLayout('forgot');
    if (S.path === '/reset-password') return authLayout('reset');
    if (S.path === '/dashboard') return dashboard();
    return notFound();
  }

  function setSeo() {
    let meta = S.cms.pageMeta?.[S.path];const managed=(S.cms.pages||[]).find(p=>p.path===S.path);if(!meta&&managed)meta={title:managed.title,description:managed.description||managed.title};
    if (S.path.startsWith('/courses/')) { const course = courseById(decodeURIComponent(S.path.split('/')[2] || '')); if (course) meta = {title:{[S.lang]:`${course.code} — ${L(course.title)} | KÄMIRAN`},description:course.summary}; }
    if (S.path.startsWith('/news/')) { const article = (S.cms.news || []).find(item => item.id === decodeURIComponent(S.path.split('/')[2] || '')); if (article) meta = {title:{[S.lang]:`${L(article.title)} | KÄMIRAN`},description:article.summary}; }
    document.title = meta ? L(meta.title) : 'KÄMIRAN';
    const description = document.querySelector('meta[name=description]');
    if (description && meta) description.content = L(meta.description);
  }

  function bindLinks() {
    document.querySelectorAll('a[data-link]').forEach(anchor => { anchor.onclick = event => { if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || anchor.target === '_blank') return; event.preventDefault(); navigate(anchor.getAttribute('href')); }; });
    document.querySelectorAll('[data-lang]').forEach(button => { button.onclick = () => setLang(button.dataset.lang); });
  }

  function bindHeader() {
    const header = document.querySelector('.site-header');
    const drawer = document.getElementById('mobileMenu');
    const menu = header?.querySelector('[data-action=menu]');
    if (!header || !drawer || !menu) return;
    const events = new AbortController();
    const desktop = matchMedia('(min-width: 80.001rem)');
    const backdrop = header.querySelector('[data-action=menu-backdrop]');
    let opened = false;
    const focusables = () => [...drawer.querySelectorAll('a[href],button:not([disabled]),input')];
    const toggle = (open, restoreFocus = true) => {
      opened = Boolean(open) && (!desktop.matches || header.classList.contains('nav-overflow'));
      drawer.classList.toggle('open', opened);
      drawer.inert = !opened;
      drawer.setAttribute('aria-hidden', String(!opened));
      menu.setAttribute('aria-expanded', String(opened));
      document.body.classList.toggle('menu-open', opened);
      if (backdrop) backdrop.hidden = !opened;
      if (opened) focusables()[0]?.focus({preventScroll:true});
      else if (restoreFocus) menu.focus({preventScroll:true});
    };
    menu.addEventListener('click', () => toggle(!opened), {signal:events.signal});
    header.querySelector('[data-action=menu-close]')?.addEventListener('click', () => toggle(false), {signal:events.signal});
    backdrop?.addEventListener('click', () => toggle(false), {signal:events.signal});
    document.addEventListener('keydown', event => {
      if (!opened) return;
      if (event.key === 'Escape') { event.preventDefault(); toggle(false); }
      if (event.key === 'Tab') {
        const list = focusables(), first = list[0], last = list[list.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }, {signal:events.signal});
    const measure = () => {
      const row=header.querySelector('.header-inner'),nav=header.querySelector('.main-nav'),actions=header.querySelector('.header-actions'),brand=header.querySelector('.brand');
      if(row&&nav&&actions&&brand&&desktop.matches){
        const clone=nav.cloneNode(true);clone.setAttribute('aria-hidden','true');clone.style.cssText='display:flex!important;position:fixed!important;visibility:hidden;pointer-events:none;width:max-content!important;max-width:none!important;flex:none!important;left:-10000px;top:0';row.appendChild(clone);
        const need=clone.getBoundingClientRect().width;clone.remove();
        const gap=parseFloat(getComputedStyle(row).gap)||18;
        const menuWidth=header.classList.contains('nav-overflow')?((header.querySelector('.menu-button')?.getBoundingClientRect().width||0)+parseFloat(getComputedStyle(actions).gap||0)):0;const room=row.clientWidth-brand.getBoundingClientRect().width-actions.getBoundingClientRect().width+menuWidth-gap*2;
        header.classList.toggle('nav-overflow',need>room+1);
      }else header.classList.remove('nav-overflow');
      // Do not fix the header to a guessed pixel height: use its actual layout height.
      const height = Math.ceil(header.getBoundingClientRect().height);
      if (height) document.documentElement.style.setProperty('--header-total', `${height}px`);
      if (desktop.matches && !header.classList.contains('nav-overflow') && opened) toggle(false, false);
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(header);
    addEventListener('resize', measure, {signal:events.signal});
    measure();
    document.fonts?.ready.then(()=>{if(!events.signal.aborted)measure();});
    S.headerCleanup = () => { events.abort(); observer?.disconnect(); document.body.classList.remove('menu-open'); };
  }

  function bindHeroSlider() {
    const slider = document.querySelector('[data-hero-slider]');
    if (!slider) return;
    const slides = [...slider.querySelectorAll('[data-hero-slide]')];
    const dots = [...slider.querySelectorAll('[data-hero-dot]')];
    if (!slides.length) return;
    const label = slider.querySelector('[data-hero-current]');
    const progress = slider.querySelector('[data-hero-progress]');
    const pauseButton = slider.querySelector('[data-hero-pause]');
    const pauseIcon = slider.querySelector('[data-hero-pause-icon]');
    const interval = Math.max(3000, Number(slider.dataset.interval) || 10000);
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const events = new AbortController();
    const labels = heroLabels();
    let current = Math.min(S.heroIndex || 0, slides.length - 1);
    let timer = null, hovered = false, focused = false;
    const paused = () => S.heroUserPaused || hovered || focused || document.hidden || reducedMotion.matches;
    const updatePauseButton = () => {
      const stopped = S.heroUserPaused || reducedMotion.matches;
      pauseButton?.setAttribute('aria-pressed', String(stopped));
      pauseButton?.setAttribute('aria-label', stopped ? labels.play : labels.pause);
      if (pauseIcon) pauseIcon.textContent = stopped ? '▶' : 'Ⅱ';
    };
    const schedule = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      updatePauseButton();
      if (progress) { progress.style.animation = 'none'; void progress.offsetWidth; }
      if (paused() || slides.length < 2) return;
      if (progress) progress.style.animation = `heroProgress ${interval}ms linear forwards`;
      timer = setTimeout(() => { show(current + 1); schedule(); }, interval);
    };
    const show = index => {
      current = (index + slides.length) % slides.length;
      S.heroIndex = current;
      slides.forEach((slide,i) => {
        const active = i === current;
        slide.inert = !active;
        slide.classList.toggle('active', active);
        slide.setAttribute('aria-hidden', String(!active));
      });
      // Warm the next photograph before its fade without requesting any external URLs.
      [current, (current + 1) % slides.length].forEach(index => {
        const image = slides[index].querySelector('img');
        if (image) image.loading = 'eager';
      });
      dots.forEach((dot,i) => {
        dot.classList.toggle('active', i === current);
        dot.setAttribute('aria-current', String(i === current));
      });
      if (label) label.textContent = String(current + 1).padStart(2, '0');
    };
    const listen = (element,event,fn) => element?.addEventListener(event,fn,{signal:events.signal});
    listen(slider.querySelector('[data-hero-prev]'),'click',() => {show(current - 1);schedule();});
    listen(slider.querySelector('[data-hero-next]'),'click',() => {show(current + 1);schedule();});
    dots.forEach(dot => listen(dot,'click',() => {show(Number(dot.dataset.heroDot));schedule();}));
    listen(pauseButton,'click',() => {S.heroUserPaused = !S.heroUserPaused;schedule();});
    listen(slider,'mouseenter',() => {hovered = true;schedule();});
    listen(slider,'mouseleave',() => {hovered = false;schedule();});
    listen(slider,'focusin',() => {focused = true;schedule();});
    listen(slider,'focusout',event => {if (!slider.contains(event.relatedTarget)) {focused = false;schedule();}});
    listen(document,'visibilitychange',schedule);
    listen(reducedMotion,'change',schedule);
    S.heroCleanup = () => {if (timer !== null) clearTimeout(timer);events.abort();};
    show(current);schedule();
  }

  function bindPage() {
    bindLinks();
    bindHeader();
    bindHeroSlider();
    bindBusinessForms();bindProgrammePanel();
    if (S.path === '/catalog') bindCatalog();
    if (S.path === '/materials'&&canMaterials()) bindMaterials();
    if (S.path === '/tests' && canTests()) bindTests();
    if (S.path.startsWith('/tests/') && canTests()) bindTestForm(decodeURIComponent(S.path.split('/')[2] || ''));
    if (S.path === '/certificates') bindVerify();
    if (S.path === '/contacts') bindContact();
    if (document.querySelector('#loginForm,#registerForm,#forgotForm,#resetForm')) bindAuth();
    if (S.path === '/dashboard') bindDashboard();
  }

  function render({preserveScroll = false} = {}) {
    const top = preserveScroll ? window.scrollY : 0;
    S.heroCleanup?.(); S.heroCleanup = null;
    S.headerCleanup?.(); S.headerCleanup = null;
    root.innerHTML = route();
    bindPage();
    window.KamiranCanvas?.rendered();
    // Avoid a smooth scroll from a replaced page's old height when changing language.
    const style = document.documentElement.style;
    const previous = style.scrollBehavior;
    style.scrollBehavior = 'auto';
    window.scrollTo({top, left:0, behavior:'instant'});
    style.scrollBehavior = previous;
  }
  function navigate(href) {
    const url = new URL(href,location.origin);
    if(url.origin!==location.origin || !['http:','https:'].includes(url.protocol)){location.assign(url.href);return;}
    if(/^\/admin(?:\/|$)/.test(url.pathname)){location.assign(url.pathname+url.search+url.hash);return;}
    const same=url.pathname===S.path&&url.search===(''+S.query?'?'+S.query:'');
    history.pushState({},'',url.pathname+url.search+url.hash);
    S.path=url.pathname;S.query=url.searchParams;
    if(!same||!url.hash){S.heroIndex=0;document.body.classList.remove('menu-open');render();}
    if(url.hash)requestAnimationFrame(()=>{try{document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView({behavior:'smooth',block:'start'});}catch{}});
  }
  function toast(message,type = 'ok') {
    let zone = document.querySelector('.toast-zone');
    if (!zone) { zone = document.createElement('div'); zone.className = 'toast-zone'; document.body.appendChild(zone); }
    const node = document.createElement('div'); node.className = `toast ${type}`; node.textContent = message; zone.appendChild(node); setTimeout(() => node.remove(),3500);
  }
  async function syncUser() { try { const data = await api('/api/auth/status'); S.user = data.user || null; } catch { S.user = null; } }
  async function refreshUserCms() { await syncUser(); try { const preview = S.query.get('preview') === 'draft' ? '?preview=draft' : ''; S.cms = await api('/api/cms' + preview); } catch {} }
  async function init() {
    try {
      const preferred = localStorage.getItem('kamiran_lang');
      S.lang = S.query.get('preview')==='draft' && ['tm','ru','en'].includes(S.query.get('lang')) ? S.query.get('lang') : ['tm','ru','en'].includes(preferred) ? preferred : 'tm';
      document.documentElement.lang = S.lang;
      const preview = S.query.get('preview') === 'draft' ? '?preview=draft' : '';
      const [cms,auth,config] = await Promise.all([api('/api/cms' + preview),api('/api/auth/status'),api('/api/auth/config')]);
      S.cms = cms; S.user = auth.user || null; S.authConfig = config;
      document.cookie='kamiran_lang='+S.lang+'; Path=/; SameSite=Lax';
      applyTheme(); render();
    } catch (error) {
      console.error(error);
      root.innerHTML = `<div class="not-found-premium"><span>!</span><h1>KÄMIRAN</h1><p>${esc(error.message)}</p></div>`;
    }
  }

  addEventListener('popstate',() => { S.path = location.pathname; S.query = new URLSearchParams(location.search); render(); });
  addEventListener('focus',async()=>{if(!S.cms || (studioPreview()&&S.query.get('visual')==='1'))return;const before=JSON.stringify([S.user?.permissions,S.cms?.publishedRevision]);await refreshUserCms();if(before!==JSON.stringify([S.user?.permissions,S.cms?.publishedRevision]))render({preserveScroll:true});});

  document.addEventListener('click', event=>{
    if(!studioPreview() || window.parent===window || S.query.get('studio')!=='1' || S.query.get('visual')==='1')return;
    const section=event.target.closest('[data-section-id]');if(!section)return;
    if(event.target.closest('input,select,textarea,button'))return;
    event.preventDefault();event.stopPropagation();
    window.parent.postMessage({type:'kamiran:edit-section',sectionId:section.dataset.sectionId},location.origin);
  },true);
  window.KamiranCanvas?.install({
    state:()=>S, localized:L, previewPage:id=>{S.visualPageId=id;},
    render:()=>{applyTheme();render({preserveScroll:true});},
    pauseHero:()=>{S.heroUserPaused=true;}
  });
  init();
})();
