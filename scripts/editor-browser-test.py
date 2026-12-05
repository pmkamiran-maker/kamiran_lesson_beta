"""v70 Chromium renderer and UI tests against actual Node HTML/API via local test adapter.
This does not certify native browser navigation/iframe postMessage or physical mobile devices.
No production runtime is modified. Node routes and handlers are exercised separately in editor-test.js.
"""
from pathlib import Path
import json,os,sys,time,shutil,socket,subprocess,tempfile,hashlib,urllib.request
from playwright.sync_api import sync_playwright
from studio_browser_transport import StudioTransport
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'docs/screenshots/v70';OUT.mkdir(parents=True,exist_ok=True)
report=ROOT/'docs/V70_BROWSER_RESULTS.json';rows=[];errors=[]
def check(name,ok=True):
 rows.append({'name':name,'pass':bool(ok)});print(('PASS 'if ok else 'FAIL ')+name,flush=True)
 if not ok:raise AssertionError(name)
tmp=tempfile.TemporaryDirectory(prefix='kamiran-editor70-ui-');dst=Path(tmp.name)
shutil.copy2(ROOT/'server.js',dst/'server.js')
for d in ['src','public']:shutil.copytree(ROOT/d,dst/d)
(dst/'runtime').mkdir();c=json.loads((ROOT/'src/default-cms.json').read_text(encoding='utf-8'))
for k in ['users','applications','businessRequests','certificates','testResults']:c[k]=[]
salt='temporary-ui70';pwd='Local-UI70-only!';c['users']=[dict(id='qa-owner',email='owner@qa70.test',name='Test Owner',firstName='Test',lastName='Owner',role='superadmin',enabled=True,mustChangePassword=False,providers=['local'],passwordSalt=salt,passwordHash=hashlib.scrypt(pwd.encode(),salt=salt.encode(),n=16384,r=8,p=1,dklen=64).hex())]
(dst/'runtime/cms.json').write_text(json.dumps(c,ensure_ascii=False),encoding='utf-8');(dst/'runtime/one_c_queue.json').write_text('{}')
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
BASE='http://127.0.0.1:'+str(port);proc=subprocess.Popen(['node','server.js'],cwd=dst,env={**os.environ,'PORT':str(port),'PUBLIC_BASE_URL':BASE,'KAMIRAN_SKIP_BOOTSTRAP':'1','ONE_C_INTEGRATION_ENABLED':'false'},stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
try:
 for _ in range(60):
  try:urllib.request.urlopen(BASE+'/health',timeout=1);break
  except Exception:time.sleep(.1)
 with sync_playwright() as pw:
  exe=os.environ.get('CHROMIUM_EXECUTABLE')or shutil.which('chromium')or shutil.which('chrome');b=pw.chromium.launch(executable_path=exe,headless=True,args=['--no-sandbox'])
  ap=b.new_page(viewport={'width':1600,'height':1050});ap.set_default_timeout(10000);ap.on('pageerror',lambda e:errors.append(str(e)));ap.on('dialog',lambda d:d.accept());a=StudioTransport(BASE,ap,'ru');a.post('/api/auth/login',data={'email':'owner@qa70.test','password':pwd});a.load('/admin');a.wait('#builderPage')
  check('All 11 pages directly selectable in admin',ap.locator('#builderPage option').count()==11)
  check('Each page has a direct sidebar entry',ap.locator('[data-page-open]').count()==11)
  check('Public certificates flagged off in admin',not a.get('/api/admin/cms/draft').json()['cms']['pages'][4]['enabled'])
  frame=a.preview();check('Actual draft HTML renders in preview',frame.locator('[data-section-id]').count()>=9)
  ap.screenshot(path=str(OUT/'admin-all-pages.png'))
  gp=b.new_page(viewport={'width':1640,'height':1000});gp.on('pageerror',lambda e:errors.append(str(e)));g=StudioTransport(BASE,gp,'tm');g.load('/');g.wait('.site-header');gp.wait_for_timeout(150)
  check('Certificate nav absent from public DOM',gp.locator('a[href="/certificates"]').count()==0)
  check('Header stays in one row without overlap',gp.evaluate("""()=>{let n=document.querySelector('.main-nav'),a=document.querySelector('.header-actions'),b=document.querySelector('.brand');let nr=n.getBoundingClientRect(),ar=a.getBoundingClientRect(),br=b.getBoundingClientRect();return nr.width===0||nr.right<=ar.left+1&&nr.left>=br.right-1}"""))
  gp.screenshot(path=str(OUT/'home-tm-desktop.png'))
  # All active public sections have the same controls; verify opening one existing block on every requested page.
  for page in ['home','catalog','company','enterprise','tenders','construction','news','contacts','certificates']:
   a.load('/admin?tab=builder&page='+page);a.wait('#builderPage');check('Builder selects page '+page,ap.locator('#builderPage').input_value()==page)
   blocks=a.get('/api/admin/cms/draft').json()['cms']['sections'];sec=next(s for s in blocks if s['page']==page and s['type']!='hero')
   ap.locator('[data-section-edit="'+sec['id']+'"]').click();check('Seven editor tabs '+page,ap.locator('[data-editor-tab]').count()==7)
   ap.locator('[data-editor-tab="style"]').click();check('Font and dimensions '+page,ap.locator('[data-style=fontFamily]').count()==1 and ap.locator('[data-style=maxWidth]').count()==1)
   ap.locator('[data-editor-tab="video"]').click();check('Video upload available '+page,ap.locator('#studioVideoUpload').is_visible())
   ap.locator('[data-close-modal]').first.click()
  # Real edits through controls, not test-only replacement of application functions.
  a.load('/admin?tab=builder&page=tenders');a.wait('#builderPage');ap.locator('[data-section-edit=tenders_scope]').click()
  ap.locator('[data-tri-name=title][data-lang=ru]').fill('Редактируемый тендерный раздел')
  ap.locator('[data-editor-tab=style]').click();ap.locator('[data-style=fontFamily]').select_option('georgia');ap.locator('[data-style=headingSize]').fill('38');ap.locator('[data-style=imageHeight]').fill('245');ap.locator('[data-style=maxWidth]').fill('1100');ap.locator('[data-style=lineHeight]').fill('1.7');ap.screenshot(path=str(OUT/'editor-fonts-and-sizes.png'))
  ap.locator('[data-editor-tab=items]').click();cards=ap.locator('[data-item-editor]');check('Each tender card is individually editable',cards.count()==3)
  cards.nth(0).locator('[data-tri-name=itemTitle][data-lang=ru]').fill('Новая подпись карточки')
  cards.nth(1).locator('[data-media-picker]').select_option('/img/external/v64/worker-team-helmets.jpg')
  cards.nth(0).locator('[data-upload-target]').set_input_files(str(ROOT/'public/img/external/v64/blueprint.jpg'))
  ap.wait_for_function("document.querySelector('[data-item-editor] [data-path-input]').value.includes('/generated/')")
  check('Image physically uploaded through picker',cards.nth(0).locator('[data-path-input]').input_value().startswith('/img/generated/'))
  ap.locator('[data-editor-tab=files]').click();ap.locator('#studioAttachmentUpload').set_input_files({'name':'editor-proof.txt','mimeType':'text/plain','buffer':b'KAMIRAN file upload proof'})
  ap.wait_for_selector('[data-attachment]');fid=ap.locator('[data-attachment]').get_attribute('data-attachment');check('Document attached to section',bool(fid))
  ap.locator('[data-editor-tab=video]').click();ap.locator('#studioVideoUpload').set_input_files(str(ROOT/'scripts/fixtures/editor-video.webm'));ap.wait_for_selector('[data-studio-video]');vid=ap.locator('[data-studio-video]').get_attribute('data-studio-video');ap.wait_for_function("!document.querySelector('#studioSectionForm button[type=submit]').disabled")
  ap.locator('[data-tri-name=videoTitle][data-lang=ru]').fill('Проверка загрузки видео — тестовый файл');ap.screenshot(path=str(OUT/'editor-video-upload.png'))
  check('Video uploaded through browser controls',bool(vid));check('Unpublished video blocked to guests',g.get('/api/studio/files/'+vid+'?inline=1').status==404)
  ap.locator('#studioSectionForm button[type=submit]').click();ap.wait_for_selector('.admin-modal-backdrop',state='detached');ap.wait_for_timeout(120)
  check('Draft stored on server',a.get('/api/admin/cms/draft').json()['hasDraft'])
  g.storage['kamiran_lang']='ru';g.loaded=False;g.load('/tenders');g.wait('.site-header');check('Unpublished content not visible', 'Редактируемый тендерный раздел' not in gp.locator('main').inner_text())
  ap.locator('#publishBtn').click();ap.wait_for_function("document.querySelector('#draftState').textContent==='Опубликованная версия'")
  g.load('/tenders');g.wait('.site-header');check('Published heading visible',gp.locator('[data-section-id=tenders_scope] h2').inner_text()=='Редактируемый тендерный раздел')
  check('Published font actually applied','Georgia' in gp.locator('[data-section-id=tenders_scope] h2').evaluate('(e)=>getComputedStyle(e).fontFamily'))
  check('Image height actually applied',gp.locator('[data-section-id=tenders_scope] .feature-visual').first.evaluate('(e)=>Math.round(e.getBoundingClientRect().height)')==245)
  check('Published array item visible','Новая подпись карточки' in gp.locator('[data-section-id=tenders_scope]').inner_text())
  check('Document accessible after publish',g.get('/api/studio/files/'+fid).status==200)
  check('Video accessible after publish',g.get('/api/studio/files/'+vid+'?inline=1').status==200)
  check('Video element rendered in actual section',gp.locator('[data-section-id=tenders_scope] video').count()==1)
  gp.locator('[data-section-id=tenders_scope] video').evaluate('(v)=>v.load()');gp.wait_for_function("document.querySelector('[data-section-id=tenders_scope] video').readyState>=1")
  check('Browser can decode uploaded WebM container',gp.locator('[data-section-id=tenders_scope] video').evaluate('(v)=>v.videoWidth')==320)
  # Reopening uses server-backed values.
  a.load('/admin?tab=builder&page=tenders');a.wait('#builderPage');ap.locator('[data-section-edit=tenders_scope]').click();ap.locator('[data-editor-tab=style]').click();check('Reopened font retained',ap.locator('[data-style=fontFamily]').input_value()=='georgia');ap.locator('[data-close-modal]').first.click()
  # Edit contact data at its precise source and form labels at page scope.
  a.load('/admin?tab=builder&page=contacts');a.wait('#builderPage');ap.locator('[data-section-edit=body_contacts_1]').click();ap.locator('[data-editor-tab=data]').click();# Editing nested fields changes the exact contact record used by the renderer.
  ap.locator('textarea[data-nest=\'["contacts","phones",0]\']').fill('+993 00 70 70 70');ap.screenshot(path=str(OUT/'editor-contact-data.png'))
  ap.locator('#studioSectionForm button[type=submit]').click();ap.wait_for_selector('.admin-modal-backdrop',state='detached');ap.locator('#editPageCopy').click();ap.locator('textarea[data-nest=\'["send","ru"]\']').fill('Отправить запрос на обучение');ap.locator('#pageCopySave').click();ap.wait_for_selector('.admin-modal-backdrop',state='detached');ap.locator('#publishBtn').click();ap.wait_for_function("document.querySelector('#draftState').textContent==='Опубликованная версия'")
  g.load('/contacts');g.wait('#contactForm');check('Actual contact phone changed','+993 00 70 70 70' in gp.locator('.contact-details').inner_text());check('Actual submit label changed',gp.locator('#contactForm button[type=submit]').inner_text().startswith('Отправить запрос на обучение'))
  # Collection navigation stays inside admin and edits actual programme records.
  a.load('/admin?tab=builder&page=catalog');a.wait('#builderPage');ap.locator('[data-page-collection=courses]').click();ap.wait_for_selector('[data-course-edit=c02]');ap.locator('[data-course-edit=c02]').click();ap.locator('[data-tri-name=title][data-lang=ru]').fill('Новая программа C02 — проверка редактора');ap.locator('#courseForm .btn-primary').click();ap.wait_for_selector('.admin-modal-backdrop',state='detached');ap.locator('#publishBtn').click();ap.wait_for_function("document.querySelector('#draftState').textContent==='Опубликованная версия'");g.load('/courses/c02');g.wait('.site-header');check('Edited course record appears on its own page','Новая программа C02' in gp.locator('h1').inner_text())
  # Hidden still blocks the file/video; turning section off never removes it from administrator tools.
  a.load('/admin?tab=builder&page=tenders');a.wait('#builderPage');ap.locator('[data-section-edit=tenders_scope]').click();ap.locator('[data-editor-tab=access]').click();ap.locator('#studioSectionForm select[name=enabled]').select_option('false');ap.locator('#studioSectionForm button[type=submit]').click();ap.wait_for_selector('.admin-modal-backdrop',state='detached');ap.locator('#publishBtn').click();ap.wait_for_function("document.querySelector('#draftState').textContent==='Опубликованная версия'");g.load('/tenders');g.wait('.site-header');check('Disabled block absent from public DOM',gp.locator('[data-section-id=tenders_scope]').count()==0);check('Video blocked after disabling section',g.get('/api/studio/files/'+vid+'?inline=1').status==404)
  # Add a page/menu and a section through the same UI, then verify rendered route.
  a.load('/admin?tab=builder&page=enterprise');a.wait('#builderPage');ap.locator('#studioNewPage').click();ap.locator('#pageForm [name=path]').fill('/qa-editor-services')
  for l in ['tm','ru','en']:ap.locator(f'[data-tri-name=pageTitle][data-lang={l}]').fill('QA editor services')
  ap.locator('#pageForm [name=menu]').check();ap.locator('#pageForm .btn-primary').click();ap.wait_for_selector('.admin-modal-backdrop',state='detached');check('New page created through editor',ap.locator('#builderPage').input_value()=='qa-editor-services')
  ap.locator('#addSectionBtn').click();ap.locator('#studioSectionForm [name=type]').select_option('html');ap.locator('[data-tri-name=title][data-lang=ru]').fill('QA new editable block');ap.locator('[data-tri-name=body][data-lang=ru]').fill('<p>QA newly published section text</p>');ap.locator('#studioSectionForm button[type=submit]').click();ap.wait_for_selector('.admin-modal-backdrop',state='detached');ap.locator('#publishBtn').click();ap.wait_for_function("document.querySelector('#draftState').textContent==='Опубликованная версия'")
  g.load('/qa-editor-services');g.wait('.site-header');check('New page route and section are published','QA newly published section text' in gp.locator('main').inner_text());check('New page menu link is rendered',gp.locator('.main-nav a[href="/qa-editor-services"]').count()==1)
  # Hero videos/files sit outside individual carousel slides, not only inside the first slide.
  d=a.get('/api/admin/cms/draft').json();h=next(x for x in d['cms']['sections']if x['id']=='home_hero');h['videos']=[{'id':vid,'name':'QA WebM','title':{'tm':'QA','ru':'QA','en':'QA'}}]
  a.post('/api/admin/cms/publish',data={'cms':d['cms'],'contentRevision':d['contentRevision'],'draftRevision':d['draftRevision']});g.load('/');g.wait('.site-header');check('Hero media is outside slides',gp.locator('[data-section-id=home_hero] > .cms-section-extras video').count()==1)
  # Test sample content is isolated. Restore seeded content only in this disposable test site for screenshots/layout.
  c['contentRevision']=100;(dst/'runtime/cms.json').write_text(json.dumps(c,ensure_ascii=False),encoding='utf-8')
  for f in (dst/'runtime').glob('cms_draft*.json'):f.unlink()
  active=['/','/catalog','/company','/enterprise','/tenders','/construction','/news','/contacts']
  for lang in ['tm','ru','en']:
   for width in [1640,1366,1024,768,390,320]:
    gp.set_viewport_size({'width':width,'height':960 if width>768 else 844});g.storage['kamiran_lang']=lang;g.loaded=False
    for path in active:
     g.load(path);g.wait('.site-header');gp.wait_for_timeout(30)
     check('No horizontal overflow '+path+' '+lang+' '+str(width),gp.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
     check('Certificates absent '+path+' '+lang+' '+str(width),gp.locator('a[href="/certificates"]').count()==0)
     check('Header elements do not collide '+path+' '+lang+' '+str(width),gp.evaluate("""()=>{const n=document.querySelector('.main-nav').getBoundingClientRect(),a=document.querySelector('.header-actions').getBoundingClientRect(),b=document.querySelector('.brand').getBoundingClientRect();return n.width===0||n.right<=a.left+1&&n.left>=b.right-1}"""))
     if path=='/' and lang=='tm' and width==390:gp.screenshot(path=str(OUT/'home-tm-mobile.png'))
     if path=='/tenders' and lang=='ru' and width==1640:gp.screenshot(path=str(OUT/'tenders-desktop.png'),full_page=True)
  a.load('/admin?tab=builder&page=company');a.wait('#builderPage');a.preview();ap.screenshot(path=str(OUT/'admin-company-sections.png'))
  ap.locator('[data-section-edit=body_company_3]').click();ap.locator('[data-editor-tab=items]').click();ap.screenshot(path=str(OUT/'editor-content-array.png'))
  check('No application JavaScript exceptions',not errors)
  b.close()
 report.write_text(json.dumps({'pass':True,'checks':rows,'errors':errors,'method':'Chromium actual markup/scripts/styles with Node HTTP/API transport adapter; native navigation/iframe messaging and physical devices excluded'},ensure_ascii=False,indent=2),encoding='utf-8')
 print('v70 UI PASS:',len(rows),'checks.',flush=True)
finally:
 proc.terminate()
 try:proc.wait(timeout=6)
 except subprocess.TimeoutExpired:proc.kill();proc.wait()
 tmp.cleanup()
