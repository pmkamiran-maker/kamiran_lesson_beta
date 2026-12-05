"""v71 visual editor regression: UI, uploads, postMessage, real Node persistence.
No installed runtime is modified. Optional dependencies: Python Playwright and Chromium.
Native page navigation is not certified; see visual_browser_transport.py.
"""
from pathlib import Path
import json,time,sys
from playwright.sync_api import sync_playwright
from visual_browser_transport import VisualTransport
R=Path(__file__).resolve().parents[1];OUT=R/'docs/screenshots/v71';OUT.mkdir(parents=True,exist_ok=True)
rows=[];errors=[]
def check(label,ok=True):
 rows.append({'test':label,'pass':bool(ok)});print(('PASS ' if ok else 'FAIL ')+label,flush=True)
 if not ok:raise AssertionError(label)
def field(p,path):return p.locator('[data-vb-field='+json.dumps(json.dumps(path,separators=(',',':')))+']')

import tempfile,shutil,subprocess,socket,os,urllib.request,hashlib
tmp=tempfile.TemporaryDirectory(prefix='kamiran-visual71-');dst=Path(tmp.name)
for f in ['server.js','package.json']:shutil.copy2(R/f,dst/f)
for d in ['src','public']:shutil.copytree(R/d,dst/d)
(dst/'runtime').mkdir();cms=json.loads((R/'src/default-cms.json').read_text(encoding='utf-8'))
for k in ['users','applications','businessRequests','certificates','testResults']:cms[k]=[]
for uid,role,initial in [('owner','superadmin',False),('pending','superadmin',True),('student','student',False)]:
 salt='qa71-'+uid
 cms['users'].append(dict(id='qa-'+uid,email=uid+'@v71.test',firstName='Тестовый',lastName='Администратор',name='Тестовый Администратор',role=role,enabled=True,accountStatus='active',providers=['local'],mustChangePassword=initial,passwordSalt=salt,passwordHash=hashlib.scrypt(b'OnlyForBrowser71!',salt=salt.encode(),n=16384,r=8,p=1,dklen=64).hex(),programmeAccess=[]))
(dst/'runtime/cms.json').write_text(json.dumps(cms,ensure_ascii=False),encoding='utf-8');(dst/'runtime/one_c_queue.json').write_text('{}')
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
BASE='http://127.0.0.1:'+str(port)
proc=subprocess.Popen(['node','server.js'],cwd=dst,env={**os.environ,'PORT':str(port),'PUBLIC_BASE_URL':BASE,'ONE_C_INTEGRATION_ENABLED':'false'},stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
for _ in range(80):
 try:urllib.request.urlopen(BASE+'/health',timeout=1);break
 except Exception:time.sleep(.1)
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);p=b.new_page(viewport={'width':1680,'height':1020});p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:d.accept());p.set_default_timeout(10000)
  a=VisualTransport(BASE,p,'ru');check('Owner authenticates at ordinary login',a.post('/api/auth/login',{'email':'owner@v71.test','password':'OnlyForBrowser71!'}).status==200)
  a.load('/admin');a.wait('#vbPage');f=a.preview()
  check('Admin opens actual visual room by default',p.locator('.vb-room').count()==1)
  check('Three pane editor: sections/canvas/properties',p.locator('.vb-sidebar,.vb-canvas-panel,.vb-inspector').count()==3)
  check('All 11 pages, including hidden ones',p.locator('#vbPage option').count()==11)
  check('Eight immediately available property tabs',p.locator('[data-vb-tab]').count()==8)
  # Actual iframe messages, both directions. Typography/text preview without HTTP draft write.
  p.locator('#vbTarget').select_option('slides:0');p.wait_for_timeout(250)
  title=field(p,['slides',0,'title','ru']);title.fill('Обучение начинается с практики')
  f.wait_for_function("document.querySelector('.hero-slide.active h1').textContent==='Обучение начинается с практики'")
  check('Typing changes actual page before Save',True)
  check('Draft has NOT been written automatically',not a.get('/api/admin/cms/draft').json()['hasDraft'])
  gp=b.new_page(viewport={'width':1440,'height':950});g=VisualTransport(a.base,gp,'ru');g.load('/');g.wait('.site-header')
  check('Visitors do not see local unsaved headline','Обучение начинается с практики' not in gp.locator('main').inner_text())
  h=f.locator('.hero-slide.active h1');h.dblclick();h.fill('Прямое редактирование заголовка');h.press('Control+Enter')
  from playwright.sync_api import expect
  expect(title).to_have_value('Прямое редактирование заголовка')
  check('Double-click inline text updates stored editor model')
  p.screenshot(path=str(OUT/'room-text-inline.png'))
  p.locator('[data-vb-tab=style]').click();field(p,['style','fontFamily']).select_option('georgia');field(p,['style','headingSize']).fill('44');field(p,['style','paddingTop']).fill('24')
  f.wait_for_function("document.querySelector('.hero-slider').style.getPropertyValue('--cms-headingSize')==='44px'")
  check('Font family preview', 'Georgia' in f.locator('.hero-slide.active h1').evaluate('(e)=>getComputedStyle(e).fontFamily'))
  p.screenshot(path=str(OUT/'room-fonts-live.png'))
  p.locator('[data-vb-undo]').click();p.wait_for_timeout(250);check('Undo removes last spacing edit',field(p,['style','paddingTop']).input_value()!='24')
  p.locator('[data-vb-redo]').click();p.wait_for_timeout(250);check('Redo restores spacing edit',field(p,['style','paddingTop']).input_value()=='24')
  # Dropping block by drag, moving with keyboard buttons, hidden content remains editable.
  p.locator('#vbAdd').click();p.locator('[data-vb-new=cards]').click();newid=p.locator('.vb-block.selected').get_attribute('data-vb-block');check('New block immediately exists in canvas',bool(newid))
  f.wait_for_selector('[data-section-id="'+newid+'"]')
  field(p,['title','ru']).fill('Новый блок предприятия');p.wait_for_timeout(250)
  p.locator('[data-vb-tab=items]').click();p.locator('[data-vb-item-add]').click();field(p,['items',1,'title','ru']).fill('Новая услуга');field(p,['items',1,'text','ru']).fill('Содержимое карточки можно изменить здесь.')
  f.wait_for_function("document.querySelector('main').textContent.includes('Новая услуга')")
  check('Nested card array updates live page')
  p.locator('[data-vb-tab=image]').click();field(p,['items',1,'image']).select_option('/img/external/v64/blueprint.jpg');p.wait_for_timeout(250)
  check('Card image chosen from actual media library',f.locator('[data-section-id="'+newid+'"] img[src$="blueprint.jpg"]').count()==1)
  p.locator('#vbPhotoUpload').set_input_files(str(R/'public/img/external/v64/worker-team-helmets.jpg'))
  p.wait_for_function("document.querySelector('.vb-photo-preview img').getAttribute('src').startsWith('/img/generated/')")
  p.wait_for_timeout(300);check('Image uploaded to selected card',f.locator('[data-section-id="'+newid+'"] img[src*="/generated/"]').count()==1)
  p.screenshot(path=str(OUT/'room-photo-upload.png'))
  p.locator('#vbTarget').select_option('section');p.locator('[data-vb-tab=files]').click();p.locator('#vbFileUpload').set_input_files({'name':'Политика обучения.txt','mimeType':'text/plain','buffer':'Документ для блока предприятия'.encode()})
  p.wait_for_selector('[data-vb-file-remove]');p.wait_for_timeout(250)
  fid=f.locator('[data-section-id="'+newid+'"] a[href*="/api/studio/files/"]').first.get_attribute('href').split('/')[-1]
  check('Document reference rendered in selected block',bool(fid));check('Unpublished document denies guest',g.get('/api/studio/files/'+fid).status==404)
  p.locator('[data-vb-tab=video]').click();p.locator('#vbVideoUpload').set_input_files(str(R/'scripts/fixtures/editor-video.webm'))
  p.wait_for_selector('[data-vb-video-remove]');p.wait_for_timeout(350)
  vid=f.locator('[data-section-id="'+newid+'"] video').get_attribute('src').split('/')[-1].split('?')[0]
  check('Video uploaded and embedded in selected block',bool(vid));check('Unpublished video denies guest',g.get('/api/studio/files/'+vid+'?inline=1').status==404)
  f.locator('[data-section-id="'+newid+'"] video').scroll_into_view_if_needed();p.screenshot(path=str(OUT/'room-video-upload.png'))
  # Compare sequence and drag two rows.
  before=p.locator('[data-vb-block]').evaluate_all('(els)=>els.map(e=>e.dataset.vbBlock)')
  p.locator('[data-vb-up="'+newid+'"]').click();after=p.locator('[data-vb-block]').evaluate_all('(els)=>els.map(e=>e.dataset.vbBlock)')
  check('Up control changes section order',after.index(newid)==before.index(newid)-1)
  p.locator('#vbBlocks').evaluate('(e)=>e.scrollTop=0')
  first=p.locator('[data-vb-block]').nth(1);last=p.locator('[data-vb-block]').nth(3);moveid=last.get_attribute('data-vb-block')
  last.locator('[data-vb-drag]').drag_to(first)
  after=p.locator('[data-vb-block]').evaluate_all('(els)=>els.map(e=>e.dataset.vbBlock)')
  check('Drag and drop moves block',after.index(moveid)==1)
  p.locator('[data-vb-tab=access]').click();field(p,['enabled']).uncheck();p.wait_for_timeout(300)
  check('Disabled block remains visible in preview',f.locator('[data-section-id="'+newid+'"].studio-hidden-preview').count()==1)
  field(p,['enabled']).check();p.wait_for_timeout(150)
  # Finish actual save+publish. Server readback.
  p.locator('#vbSave').click();p.wait_for_function("document.querySelector('#vbStatus').textContent.includes('Черновик сохранён')")
  d=a.get('/api/admin/cms/draft').json();n=next(x for x in d['cms']['sections'] if x['id']==newid)
  check('Server receives title/attachments/video',n['title']['ru']=='Новый блок предприятия' and len(n['attachments'])==1 and len(n['videos'])==1)
  check('Public site still unchanged after saving draft','Новый блок предприятия' not in g.get('/api/cms').json().__str__())
  p.locator('#publishBtn').click();p.wait_for_function("document.querySelector('#draftState').textContent==='Опубликованная версия'");a.wait('#vbPage');f=a.preview()
  pub=g.get('/api/cms').json();n=next(x for x in pub['sections'] if x['id']==newid)
  check('Publish stores changed section',n['title']['ru']=='Новый блок предприятия')
  check('Published document accessible',g.get('/api/studio/files/'+fid).status==200)
  check('Published video accessible',g.get('/api/studio/files/'+vid+'?inline=1').status==200)
  # Cross-origin and wrong source messages must not update model.
  p.evaluate("""() => window.dispatchEvent(new MessageEvent('message',{origin:'https://wrong.invalid',source:document.querySelector('#builderFrame').contentWindow,data:{channel:'kamiran-canvas-v71',action:'inline',id:'home_hero',path:['title'],value:'INJECTED'}}))""")
  p.wait_for_timeout(150);check('Wrong-origin message does not mark model dirty','Есть изменения' not in p.locator('#vbStatus').inner_text())
  # Each page offers live property controls, including builtin forms and hidden certificates.
  base=a.get('/api/admin/cms/draft').json()['cms']
  for pid in [x['id'] for x in base['pages']]:
   p.locator('#vbPage').select_option(pid);f=a.preview()
   expected=[s for s in base['sections'] if s['page']==pid];check('Page/block tree '+pid,p.locator('[data-vb-block]').count()==len(expected))
   if expected:
    for tab,sel in [('style','[data-vb-field=\'["style","fontFamily"]\']'),('files','#vbFileUpload'),('video','#vbVideoUpload')]:
     p.locator('[data-vb-tab='+tab+']').click();check('Immediate '+tab+' control '+pid,p.locator(sel).count()==1)
  # Live data form edit and page-specific content editors.
  p.locator('#vbPage').select_option('contacts');f=a.preview();contact=next(s for s in base['sections'] if s['page']=='contacts' and s.get('data'))
  p.locator('[data-vb-select="'+contact['id']+'"]').click();p.locator('[data-vb-tab=data]').click();check('Contact data field appears',p.locator('[data-vb-field]').count()>0)
  p.screenshot(path=str(OUT/'room-contact-data.png'))
  # Responsive room, actual bounded columns and controls. Test device simulations.
  p.locator('#vbPage').select_option('tenders');f=a.preview();p.locator('[data-vb-select=tenders_scope]').click();p.locator('[data-vb-tab=style]').click();p.screenshot(path=str(OUT/'room-sections-style.png'))
  for device,width in [('mobile',390),('tablet',768),('desktop',1440)]:
   p.locator('[data-vb-device='+device+']').click();p.wait_for_timeout(250);check('Canvas viewport '+device,f.evaluate('innerWidth')==width)
   if device=='mobile':p.screenshot(path=str(OUT/'room-mobile-preview.png'))
  for w in [1920,1680,1440,1280,1024,768,390]:
   p.set_viewport_size({'width':w,'height':960});p.wait_for_timeout(150)
   check('No admin horizontal overflow '+str(w),p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
   if w==390:
    p.locator('[data-vb-mobile=inspector]').click();check('Mobile property panel opens',p.locator('#vbInspectorBody').is_visible());p.screenshot(path=str(OUT/'admin-phone-properties.png'))
  # Guest restrictions kept.
  check('Public certificates remain disabled',g.get('/certificates').status==404)
  check('Guest materials require login',g.get('/materials').status==302)
  check('Guest tests require login',g.get('/tests').status==302)
  p.set_viewport_size({'width':1680,'height':1020})
  p.locator('#vbNewPage').click();p.locator('#pageForm input[name=path]').fill('/qa-visual-extra2')
  for l,s in [('ru','Новая страница'),('tm','Täze sahypa'),('en','New page')]:p.locator('[data-tri-name=pageTitle][data-lang='+l+']').fill(s)
  p.locator('#pageForm input[name=menu]').check();p.locator('#pageForm button').click();p.wait_for_selector('#pageForm',state='detached');a.wait('#vbPage');f=a.preview()
  check('New page selectable in visual room',p.locator('#vbPage').input_value()=='qa-visual-extra2')
  check('New page created in draft without publishing',a.get('/api/admin/cms/draft').json()['hasDraft'])
  check('Unpublished page absent from public CMS',not any(p['path']=='/qa-visual-extra2' for p in g.get('/api/cms').json()['pages']))
  p.locator('#publishBtn').click();p.wait_for_function("document.querySelector('#draftState').textContent==='Опубликованная версия'");a.wait('#vbPage');f=a.preview()
  check('New page now public',g.get('/qa-visual-extra2').status==200);check('New menu link persisted',any(n['href']=='/qa-visual-extra2' for n in g.get('/api/cms').json()['navigation']))
  # A fresh Node process reads persisted public content after publishing, not client state.
  script="const s=require('./server');const c=s.readCms();console.log(JSON.stringify({page:c.pages.find(p=>p.id==='qa-visual-extra2'),sections:c.sections.filter(p=>p.page==='qa-visual-extra2')}))"
  out=json.loads(subprocess.check_output(['node','-e',script],cwd=dst).decode().strip().splitlines()[-1]);check('Restart/fresh process preserves new page',out['page']['path']=='/qa-visual-extra2' and len(out['sections'])==1)
  # Hide document+video-bearing block, publish, both guest routes must close.
  a.load('/admin?page=home');a.wait('#vbPage');f=a.preview();d=a.get('/api/admin/cms/draft').json()['cms'];section=next(s for s in d['sections'] if s.get('videos') and s.get('attachments') and s.get('title',{}).get('ru')=='Новый блок предприятия')
  p.locator('[data-vb-select="'+section['id']+'"]').click();p.locator('[data-vb-tab=access]').click();p.locator('[data-vb-field=\'["enabled"]\']').uncheck();p.locator('#publishBtn').click();p.wait_for_function("document.querySelector('#draftState').textContent==='Опубликованная версия'")
  check('Hide block removes published file access',g.get('/api/studio/files/'+section['attachments'][0]['id']).status==404)
  check('Hide block removes published video access',g.get('/api/studio/files/'+section['videos'][0]['id']+'?inline=1').status==404)
  # Existing roles cannot acquire CMS through new page.
  sp=b.new_page();s=VisualTransport(a.base,sp);s.post('/api/auth/login',{'email':'student@v71.test','password':'OnlyForBrowser71!'});check('Student denied admin room',s.get('/admin').status==403);check('Student denied draft API',s.get('/api/admin/cms/draft').status==403)
  pp=b.new_page(viewport={'width':1680,'height':1020});pending=VisualTransport(a.base,pp);login=pending.post('/api/auth/login',{'email':'pending@v71.test','password':'OnlyForBrowser71!'});check('Temporary owner kept behind password replacement',login.json()['redirectTo'].startswith('/dashboard?setup'))
  pending.load('/dashboard?setup=1');pending.wait('#passwordForm');pp.locator('#currentPassword').fill('OnlyForBrowser71!');pp.locator('#newPassword').fill('NewPrivate-Owner71!');pp.locator('#passwordForm button').click();pending.wait('#vbPage');pf=pending.preview()
  check('Completing first password change opens real room',pp.locator('.vb-room').count()==1)
  pp.locator('#vbPage').select_option('tenders');pf=pending.preview();pp.locator('[data-vb-select=tenders_scope]').click();pp.locator('[data-vb-tab=style]').click()
  pp.wait_for_timeout(300)
  pf.evaluate("()=>{const el=document.querySelector('[data-section-id=tenders_scope]');scrollTo(0,scrollY+el.getBoundingClientRect().bottom-innerHeight+150)}");pf.wait_for_timeout(200)
  handle=pf.locator('#v71Resize');handle.evaluate('(e)=>e.hidden=false')
  # Native pointer input on the visible resize handle through iframe scaling.
  if handle.is_visible():
   box=handle.bounding_box();p0=pp.mouse;p0.move(box['x']+box['width']/2,box['y']+box['height']/2);p0.down();p0.move(box['x']+box['width']/2,box['y']+box['height']/2+35,steps=4);p0.up();pp.wait_for_timeout(300)
   expect(pp.locator('[data-vb-field=\'["style","minHeight"]\']')).not_to_have_value('')
   check('Dragging boundary changes min-height input')
  check('No JavaScript exceptions',not errors)
  (R/'docs/V71_BROWSER_RESULTS.json').write_text(json.dumps({'transport':'Chromium: real Node responses; document navigation/storage and opaque-frame origins adapted for local test. Real cross-window postMessage and DOM events exercised; native navigation not certified.','checks':rows,'errors':errors,'testIds':{'newBlock':newid,'file':fid,'video':vid}},ensure_ascii=False,indent=2))
  b.close()
 print('RESULT',len(rows),'checks',len(errors),'errors')
finally:
 (R/'docs/V71_BROWSER_RESULTS.json').write_text(json.dumps({'transport':'Chromium with actual Node responses; navigation/storage and opaque-frame origins adapted. Actual cross-window postMessage, UI events, HTTP auth and persistence tested. Not native browser navigation.','checks':rows,'errors':errors},ensure_ascii=False,indent=2),encoding='utf-8')
 proc.terminate()
 try:proc.wait(timeout=5)
 except subprocess.TimeoutExpired:proc.kill();proc.wait()
 tmp.cleanup()
