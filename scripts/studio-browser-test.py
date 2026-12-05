"""KÄMIRAN v68 UI integration with actual server HTML/API via local transport.
Not a native browser navigation/iframe postMessage certification.
Dependencies: Python, playwright, a Chromium executable.
All writes and test credentials are confined to a disposable site.
"""
from pathlib import Path
import json,sys,time,os,shutil,tempfile,socket,subprocess,hashlib,urllib.request
from playwright.sync_api import sync_playwright
from studio_browser_transport import StudioTransport
ROOT=Path(__file__).resolve().parents[1]
out=ROOT/'docs/screenshots/v68-tests';out.mkdir(parents=True,exist_ok=True)
chromium=os.environ.get('CHROMIUM_EXECUTABLE') or shutil.which('chromium') or shutil.which('chromium-browser') or shutil.which('chrome')
if not chromium: raise SystemExit('Set CHROMIUM_EXECUTABLE to a Chromium/Chrome executable.')
tmp=tempfile.TemporaryDirectory(prefix='kamiran-studio-ui-');dst=Path(tmp.name)
for f in ['server.js']:shutil.copy2(ROOT/f,dst/f)
for d in ['src','public']:shutil.copytree(ROOT/d,dst/d)
(dst/'runtime').mkdir()
c=json.loads((ROOT/'src/default-cms.json').read_text(encoding='utf-8'))
for key in ['users','applications','businessRequests','certificates','testResults']:c[key]=[]
c.pop('authBootstrap',None)
for name,role,pending in [('owner','superadmin',False),('pending','superadmin',True),('student','student',False)]:
 salt='v68-test-'+name;pwd='Studio68-Temporary-Test!'
 c['users'].append({'id':'studio-test-'+name,'email':name+'@v68.test','firstName':'Test','lastName':name,'name':'Test '+name,'role':role,'enabled':True,'mustChangePassword':pending,'providers':['local'],'provider':'local','passwordSalt':salt,'passwordHash':hashlib.scrypt(pwd.encode(),salt=salt.encode(),n=16384,r=8,p=1,dklen=64).hex(),'programmeAccess':[]})
(dst/'runtime/cms.json').write_text(json.dumps(c,ensure_ascii=False),encoding='utf-8')
(dst/'runtime/one_c_queue.json').write_text(json.dumps({'siteRequests':[],'siteRequestFiles':[],'oneCSyncLogs':[],'siteRequestCounters':{}}))
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
BASE='http://127.0.0.1:'+str(port)
(dst/'run-test.js').write_text("const s=require('./server');require('http').createServer(s.router).listen("+str(port)+",'127.0.0.1');")
env={**os.environ,'KAMIRAN_SKIP_BOOTSTRAP':'1','ONE_C_INTEGRATION_ENABLED':'false'}
server=subprocess.Popen(['node',str(dst/'run-test.js')],cwd=dst,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
try:
 for attempt in range(100):
  try:urllib.request.urlopen(BASE+'/health',timeout=1);break
  except Exception:time.sleep(.1)
 else:raise RuntimeError('Temporary test server did not start')
 rows=[];errors=[]
 def check(name,value=True):
  rows.append({'name':name,'pass':bool(value)})
  print(('PASS 'if value else 'FAIL ')+name,flush=True)
  if not value: raise AssertionError(name)
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=chromium,headless=True,args=['--no-sandbox'])
  ap=b.new_page(viewport={'width':1600,'height':1050});ap.set_default_timeout(8000);ap.on('pageerror',lambda e:errors.append(str(e)));tr=StudioTransport(BASE,ap,'ru')
  tr.post('/api/auth/login',data={'email':'owner@v68.test','password':'Studio68-Temporary-Test!'})
  tr.load('/admin');tr.wait('.studio-heading');ap.wait_for_timeout(400)
  check('Administrator lands in the visible builder',ap.locator('h1').inner_text()=='Комната конструктора')
  ap.locator('#builderPage').select_option('tenders');ap.wait_for_timeout(300)
  frame=tr.preview();check('Saved preview renders real tender content',frame.locator('[data-section-id="tenders_scope"] .feature-visual img').count()==3)
  ap.wait_for_timeout(50)
  ap.locator('[data-section-edit="tenders_scope"]').click();ap.wait_for_selector('#studioSectionForm');check('Block editor opens')
  check('Five editor tabs',ap.locator('[data-editor-tab]').count()==5)
  ap.locator('[data-tri-name="title"][data-lang="ru"]').fill('Проверка редактора — тендеры')
  ap.locator('[data-editor-tab="style"]').click();ap.locator('[data-style="maxWidth"]').fill('1100');ap.locator('[data-style="imageHeight"]').fill('245');ap.locator('[data-style="gap"]').fill('24');ap.locator('[data-style="paddingMobile"]').fill('32');ap.wait_for_timeout(50)
  ap.locator('[data-editor-tab="items"]').click();cards=ap.locator('[data-item-editor]');check('Three cards with separate image controls',cards.count()==3 and cards.nth(2).locator('[data-media-picker]').count()==1)
  cards.nth(1).locator('[data-media-picker]').select_option('/img/external/v64/worker-team-helmets.jpg')
  check('Second card preview changes independently','worker-team-helmets' in cards.nth(1).locator('.admin-media-preview img').get_attribute('src'))
  check('First card retains its photo','blueprint' in cards.nth(0).locator('.admin-media-preview img').get_attribute('src'))
  ap.locator('[data-editor-tab="files"]').click();ap.locator('#studioAttachmentUpload').set_input_files({'name':'instruction-qa.txt','mimeType':'text/plain','buffer':b'KAMIRAN CMS upload QA test'})
  ap.wait_for_selector('[data-attachment]');ap.wait_for_function("!document.querySelector('#studioSectionForm button[type=submit]').disabled")
  check('A real document uploads through the file picker')
  fid=ap.locator('[data-attachment]').get_attribute('data-attachment');ap.wait_for_timeout(50)
  ap.locator('#studioSectionForm button[type=submit]').click();ap.wait_for_selector('.admin-modal-backdrop',state='detached');ap.wait_for_timeout(200)
  check('Saving a block writes a server-side draft',tr.get('/api/admin/cms/draft').json()['hasDraft'])
  pub=b.new_page(viewport={'width':1440,'height':1000});pub.on('pageerror',lambda e:errors.append(str(e)));guest=StudioTransport(BASE,pub,'ru')
  check('Unpublished document not accessible to guest',guest.get('/api/studio/files/'+fid).status==404)
  guest.load('/tenders');guest.wait('.site-header');check('Draft heading not yet public','Проверка редактора' not in pub.locator('main').inner_text())
  ap.on('dialog',lambda d:d.accept());ap.locator('#publishBtn').click();ap.wait_for_function("document.querySelector('#draftState').textContent==='Опубликованная версия'");check('Publication from CMS succeeds')
  guest.load('/tenders');guest.wait('.site-header');pub.wait_for_timeout(250)
  check('Published heading rendered','Проверка редактора' in pub.locator('[data-section-id="tenders_scope"] h2').inner_text())
  check('Published width applied',pub.locator('[data-section-id="tenders_scope"] > .container').evaluate('(e)=>Math.round(e.getBoundingClientRect().width)')==1100)
  check('Published photo size applied',pub.locator('[data-section-id="tenders_scope"] .feature-visual').first.evaluate('(e)=>Math.round(e.getBoundingClientRect().height)')==245)
  check('Published attachment accessible',guest.get('/api/studio/files/'+fid).status==200)
  check('Published new photo used in second card','worker-team-helmets' in pub.locator('[data-section-id="tenders_scope"] .feature-visual img').nth(1).get_attribute('src'))
  # Stored values survive closing/reopening the modal (new API load).
  tr.load('/admin?tab=builder&page=tenders');tr.wait('.studio-heading');ap.locator('[data-section-edit="tenders_scope"]').click();ap.locator('[data-editor-tab="style"]').click()
  check('Editor reload keeps size fields',ap.locator('[data-style="maxWidth"]').input_value()=='1100');ap.locator('[data-close-modal]').first.click()
  # Test visibility in a separate request; no permission bypass.
  ap.locator('[data-section-enable="tenders_scope"]').locator('..').click();ap.locator('#saveDraftBtn').click();ap.wait_for_function("document.querySelector('#draftState').textContent.includes('Черновик сохранён')")
  ap.locator('#publishBtn').click();ap.wait_for_function("document.querySelector('#draftState').textContent==='Опубликованная версия'")
  guest.load('/tenders');guest.wait('.site-header');check('Hidden block removed from public render',pub.locator('[data-section-id="tenders_scope"]').count()==0)
  check('Attachment closes when block hidden',guest.get('/api/studio/files/'+fid).status==404)
  frame=tr.preview();check('Hidden block visible only in admin preview',frame.locator('[data-section-id="tenders_scope"]').count()==1)
  # Add an actual new page and block through the normal form.
  ap.locator('#studioNewPage').click();ap.locator('#pageForm [name="path"]').fill('/studio-ui-test')
  for l in ['tm','ru','en']:ap.locator(f'[data-tri-name="pageTitle"][data-lang="{l}"]').fill('QA studio page')
  ap.locator('#pageForm [name="menu"]').check();ap.locator('#pageForm .btn-primary').click();ap.wait_for_selector('.admin-modal-backdrop',state='detached')
  check('New page selected in builder',ap.locator('#builderPage').input_value()=='studio-ui-test')
  ap.locator('#publishBtn').click();ap.wait_for_function("document.querySelector('#draftState').textContent==='Опубликованная версия'")
  guest.load('/studio-ui-test');guest.wait('.site-header');check('New page has working route and heading','QA studio page' in pub.locator('main').inner_text());check('New page appears in navigation',pub.locator('.main-nav a[href="/studio-ui-test"]').count()==1)
  # Structured built-ins are no longer a JSON-only room.
  tr.load('/admin?tab=contentLibrary');tr.wait('#studioDataEditor');check('Built-in editor has fields, not a JSON-only textarea',ap.locator('#studioDataEditor input,#studioDataEditor textarea').count()>0 and ap.locator('#contentJson').count()==0)
  tr.load('/admin?tab=documents');tr.wait('#studioLibraryList');check('Uploaded file visible in file manager','instruction-qa.txt' in ap.locator('#studioLibraryList').inner_text())
  # Role gates remain active.
  pending=b.new_page(viewport={'width':1440,'height':1000});pt=StudioTransport(BASE,pending,'ru');pt.post('/api/auth/login',data={'email':'pending@v68.test','password':'Studio68-Temporary-Test!'});pt.load('/dashboard');pt.wait('.studio-dashboard-entry');check('First-login owner gets password setup explanation','Сначала замените временный пароль' in pending.locator('.studio-dashboard-entry').inner_text())
  check('Pending owner cannot bypass setup with direct admin URL',pt.get('/admin').status==302)
  check('No JavaScript application errors',not errors)
  b.close()

 (ROOT/'docs/V68_UI_RESULTS.json').write_text(json.dumps({'pass':all(r['pass']for r in rows),'checks':rows,'errors':errors,'method':'Chromium HTML/API local adapter; actual iframe response rendered using set_content. Native navigation and iframe postMessage excluded.'},ensure_ascii=False,indent=2),encoding='utf-8')
 print('Studio UI PASS:',len(rows),'checks; temporary runtime only.')
finally:
 server.terminate()
 try:server.wait(timeout=8)
 except subprocess.TimeoutExpired:server.kill();server.wait()
 tmp.cleanup()
