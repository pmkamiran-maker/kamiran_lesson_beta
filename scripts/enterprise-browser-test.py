"""v67 browser acceptance via a documented local render adapter.
Requires Python, playwright, Chromium. Does NOT change site runtime or disable
browser policy. Native top-level navigation and real OAuth are not tested.
"""
from pathlib import Path
import os,json,shutil,socket,subprocess,tempfile,time,urllib.request,hashlib,secrets
ROOT=Path(__file__).resolve().parent.parent
OUT=Path(os.environ.get('KAMIRAN_SCREENSHOT_DIR',ROOT/'docs/screenshots/v67'))
REPORT=Path(os.environ.get('KAMIRAN_BROWSER_REPORT',ROOT/'docs/BROWSER_V67.json'))
REPORT.parent.mkdir(parents=True,exist_ok=True)
browser_path=os.environ.get('BROWSER_PATH') or shutil.which('chromium') or shutil.which('google-chrome')
browser_options={'executable_path':browser_path} if browser_path else {}
protected=['runtime/cms.json','runtime/one_c_queue.json','src/default-cms.json']
before={p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in protected}
with tempfile.TemporaryDirectory(prefix='kamiran-v67-ui-') as td:
 temp=Path(td)
 for f in ['server.js','src/access-control.js','src/enterprise.js','src/enterprise-api.js','src/owner-bootstrap.json','src/default-cms.json','runtime/cms.json','runtime/one_c_queue.json']:
  (temp/f).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/f,temp/f)
 try:(temp/'public').symlink_to(ROOT/'public',target_is_directory=True)
 except OSError:shutil.copytree(ROOT/'public',temp/'public')
 cms=json.loads((temp/'runtime/cms.json').read_text(encoding='utf-8'))
 for name,role in [('owner','superadmin'),('learner','student'),('teacher','teacher')]:
  salt=secrets.token_hex(16)
  user={'id':'qa-v67-'+name,'firstName':'Администратор' if name=='owner' else 'Учебный','lastName':'KÄMIRAN' if name=='owner' else 'Пример','name':'Администратор KÄMIRAN' if name=='owner' else 'Учебный Пример','email':name+'@qa.test','role':role,'passwordSalt':salt,'passwordHash':hashlib.scrypt(b'DemoBrowser67-Password!',salt=salt.encode(),n=16384,r=8,p=1,dklen=64).hex(),'enabled':True,'providers':['local'],'provider':'local','programmeAccess':[] if name=='owner' else [{'courseId':'c02','status':'approved'}]}
  cms['users'].append(user)
 (temp/'runtime/cms.json').write_text(json.dumps(cms,ensure_ascii=False),encoding='utf-8')
 with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
 BASE='http://127.0.0.1:'+str(port)
 env={**os.environ,'PORT':str(port),'PUBLIC_BASE_URL':BASE,'ONE_C_INTEGRATION_ENABLED':'false','ONE_C_API_TOKEN':'','GOOGLE_CLIENT_ID':'','GOOGLE_CLIENT_SECRET':''}
 with (temp/'server.log').open('w',encoding='utf-8') as log:
  proc=subprocess.Popen(['node','server.js'],cwd=temp,env=env,stdout=log,stderr=log)
  try:
   for _ in range(100):
    try:
     with urllib.request.urlopen(BASE+'/health',timeout=1) as resp:
      if resp.status==200:break
    except Exception:time.sleep(.1)
   from pathlib import Path
   import json,traceback,sys

   from local_browser_transport import LocalTransport
   from playwright.sync_api import sync_playwright

   OUT.mkdir(parents=True,exist_ok=True)
   rows=[];errors=[];transports={}
   def attach(page,lang="ru"):
    transports[page]=LocalTransport(BASE,page,lang)
    page.on("pageerror",lambda e:errors.append(str(e)))
    return page
   def goto(page,path):
    return transports[page].load(path.replace(BASE,"",1))
   def check(name,value):
    rows.append({'name':name,'pass':bool(value)})
    if not value: print('FAIL',name,flush=True)
    if len(rows)%20==0: print('Checks:',len(rows),flush=True)
   def ready(page):
    transports[page].wait('header.site-header, .admin-shell',timeout=15000)
    page.wait_for_timeout(400)
   def shot(page,name,full=False):
    page.screenshot(path=str(OUT/(name+'.png')),full_page=full)
   with sync_playwright() as p:
    browser=p.chromium.launch(**browser_options,headless=True,args=['--no-sandbox'])
    guest=browser.new_context(viewport={'width':1440,'height':1000},device_scale_factor=1)

    page=attach(guest.new_page())
    for route,name in [('/','home'),('/enterprise','enterprise'),('/tenders','tenders'),('/construction','construction'),('/catalog','catalog'),('/certificates','certificates'),('/company','company'),('/news','news'),('/contacts','contacts'),('/login','login'),('/register','register')]:
     goto(page,BASE+route);ready(page)
     check('Page rendered '+route,page.locator('main').count()>0)
     check('No horizontal overflow '+route,page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
     check('Materials hidden '+route,page.locator('.main-nav a[href="/materials"]').count()==0)
     check('Tests hidden '+route,page.locator('.main-nav a[href="/tests"]').count()==0)
     if route in ['/','/enterprise','/construction','/certificates']:shot(page,name+'-ru-desktop',route!='/')
    # Department form really submits through the UI.
    goto(page,BASE+'/tenders');ready(page)
    form=page.locator('.business-enquiry');form.locator('[name=name]').fill('Browser QA');form.locator('[name=email]').fill('browser@qa.test');form.locator('[name=message]').fill('Test enquiry - temporary runtime only');form.locator('button').click();page.wait_for_function("document.querySelector('.business-response').textContent.includes('B-')")
    check('Tender form confirms saved request',True)
    # Shared login into admin.
    admin=browser.new_context(viewport={'width':1600,'height':1050})
    ap=attach(admin.new_page())
    goto(ap,BASE+'/login');ready(ap);ap.locator('#loginForm [name=email]').fill('owner@qa.test');ap.locator('#loginForm [name=password]').fill('DemoBrowser67-Password!');ap.locator('#loginForm .btn-primary').click();transports[ap].wait('.admin-shell',timeout=15000)
    check('Shared login opens CMS',transports[ap].current_url().endswith('/admin'))
    for tab in ['builder','pages','programmeAccess','tenderRequests','constructionRequests','certificates','users','contentLibrary']:
     ap.locator(f'[data-tab="{tab}"]').click();ap.wait_for_timeout(500)
     check('Admin tab populated '+tab,len(ap.locator('#adminContent').inner_text())>20)
     if tab in ['builder','programmeAccess','tenderRequests','certificates']:shot(ap,'admin-'+tab)
    # Actual visual editor: first slide then save draft / publish and public readback.
    ap.locator('[data-tab=builder]').click();ap.locator('#builderPage').select_option('home')
    ap.locator('[data-edit-slide="home_hero"][data-slide-index="0"]').click()
    ap.locator('[data-tri-name=slideTitle][data-lang=ru]').fill('Проверка сохранения в конструкторе')
    shot(ap,'admin-slide-editor')
    ap.locator('#heroSlideForm button[type=submit]').click() if ap.locator('#heroSlideForm button[type=submit]').count() else ap.locator('#heroSlideForm .btn-primary').click()
    ap.locator('#saveDraftBtn').click();ap.wait_for_function("document.querySelector('#draftState').textContent.includes('Черновик сохранён')")
    check('Draft saved from editor',True)
    goto(page,BASE+'/');ready(page);check('Draft not on live site',page.locator('h1').first.inner_text()!='Проверка сохранения в конструкторе')
    ap.on('dialog',lambda d:d.accept());ap.locator('#publishBtn').click();ap.wait_for_function("document.querySelector('#draftState')?.textContent==='Опубликованная версия'");ap.wait_for_timeout(500)
    goto(page,BASE+'/');ready(page);check('Published heading immediately on site',page.locator('h1').first.inner_text()=='Проверка сохранения в конструкторе')
    # Restore display in temporary runtime for screenshots.
    ap.locator('[data-tab=builder]').click();ap.locator('[data-edit-slide="home_hero"][data-slide-index="0"]').click();ap.locator('[data-tri-name=slideTitle][data-lang=ru]').fill('Безопасная работа начинается с подготовки и правильного инструктажа');ap.locator('#heroSlideForm .btn-primary').click();ap.locator('#publishBtn').click();ap.wait_for_function("document.querySelector('#draftState')?.textContent==='Опубликованная версия'");ap.wait_for_timeout(500)
    # Long name must remain inside signed-in header.
    goto(ap,BASE+'/');ready(ap);shot(ap,'owner-header-ru-desktop')
    check('Name fits desktop header',ap.locator('.account-full-name').evaluate('(el)=>el.getBoundingClientRect().bottom <= document.querySelector(".site-header").getBoundingClientRect().bottom'))
    # Student sees c02 only.
    student=browser.new_context(viewport={'width':1440,'height':1000})
    sp=attach(student.new_page())
    response=transports[sp].post('/api/auth/login',data={'email':'learner@qa.test','password':'DemoBrowser67-Password!'});check('Student login',response.status==200)
    goto(sp,BASE+'/materials');ready(sp);check('Student material cards populated',sp.locator('.material-card').count()>0 or sp.locator('main a[href*="/files/"]').count()>0)
    check('No c15 material reference',not sp.locator('main').inner_text().find('C.15')>=0)
    shot(sp,'student-c02-materials',False)
    # Upload a demonstration scan using actual CMS controls, then search by holder.
    goto(ap,BASE+'/admin');transports[ap].wait('.admin-shell');ap.locator('[data-tab=certificates]').click();ap.wait_for_timeout(300)
    ap.locator('#addCertificate').click()
    cf=ap.locator('#certForm');cf.locator('[name=firstName]').fill('Демонстрационный');cf.locator('[name=lastName]').fill('Ученик');cf.locator('[name=number]').fill('QA-0000000');cf.locator('[name=courseId]').select_option('c02')
    ap.locator('#certificateScan').set_input_files(str(ROOT/'public/img/certificates/kamiran-certificate-reference.png'))
    ap.wait_for_function("document.querySelector('#certificateScanPreview img')?.complete && !document.querySelector('#saveCertificate').disabled")
    cf.locator('[name=published]').check();cf.locator('[name=publicConsent]').check();ap.locator('#saveCertificate').click();ap.wait_for_selector('#certForm',state='detached')
    check('CMS scan upload and certificate save',True)
    goto(page,BASE+'/certificates');ready(page)
    sf=page.locator('#verifyForm');sf.locator('[name=q]').fill('Демонстрационный Ученик');sf.locator('button').click();page.wait_for_selector('.certificate-search-result img');page.wait_for_timeout(600)
    check('Published scan found by holder name',page.locator('.certificate-search-result h3').inner_text()=='Демонстрационный Ученик')
    check('Certificate scan has visible pixels',page.locator('.certificate-search-result img').evaluate('(im)=>im.complete && im.naturalWidth>100'))
    shot(page,'certificate-name-search',True)
    # Mobiles all languages including signed-in identity.
    for context,who in [(guest,'guest'),(admin,'owner'),(student,'student')]:
     mp=attach(context.new_page())
     if who!='guest': transports[mp].post('/api/auth/login',data={'email':('owner' if who=='owner' else 'learner')+'@qa.test','password':'DemoBrowser67-Password!'})
     for lang in ['tm','ru','en']:
      for width in [360,390,768]:
       mp.set_viewport_size({'width':width,'height':844});goto(mp,BASE+'/');ready(mp);mp.evaluate('(l)=>localStorage.setItem("kamiran_lang",l)',lang);goto(mp,BASE+'/');ready(mp)
       check(f'No overflow {who}/{lang}/{width}',mp.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
       if who=='owner':check(f'Name within header {lang}/{width}',mp.locator('.account-full-name').evaluate('(e)=>e.getBoundingClientRect().bottom <= document.querySelector(".site-header").getBoundingClientRect().bottom+1'))
       if width==390 and lang=='ru':shot(mp,who+'-home-ru-mobile')
     mp.close()
    check('No page JavaScript errors',len(errors)==0)
    browser.close()
   result={'pass':all(r['pass'] for r in rows),'checks':rows,'browser':'Chromium set_content + LocalTransport adapter to actual Node.js HTTP server; original JS/CSS with location/storage transport substitutions; isolated data. Top-level URL navigation and iframe navigation unavailable in this renderer.','pageErrors':errors}
   REPORT.write_text(json.dumps(result,ensure_ascii=False,indent=2))
   print('BROWSER',result['pass'],len(rows),'checks','errors',errors)
   if not result['pass']: raise AssertionError('Browser check failed; see report')
  finally:
   proc.terminate()
   try:proc.wait(timeout=5)
   except subprocess.TimeoutExpired:proc.kill();proc.wait()
   for p,digest in before.items():
    assert hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==digest,'Installed file changed: '+p
