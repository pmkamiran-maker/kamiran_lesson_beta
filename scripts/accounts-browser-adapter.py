"""v66 browser acceptance suite. Requires Python + playwright and Chromium/Chrome.
No writes to the installed site's runtime. Screenshots and JSON are the only outputs.
"""
from pathlib import Path
import hashlib, json, os, secrets, shutil, socket, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
from local_browser_transport import LocalTransport

ROOT=Path(__file__).resolve().parent.parent
OUT=Path(os.environ.get('KAMIRAN_SCREENSHOT_DIR',ROOT/'docs/screenshots/v66'))
OUT.mkdir(parents=True,exist_ok=True)
checks=[]; errors=[]; proc=None; transports={}; context_languages={}

def record(name, condition, detail=None):
    checks.append({'name':name,'pass':bool(condition),'detail':detail})
    if len(checks)%30==0: print('Browser checks completed:',len(checks),flush=True)
    if not condition: raise AssertionError(f'{name}: {detail}')
def digest(path): return hashlib.sha256(Path(path).read_bytes()).hexdigest()
protected=['runtime/cms.json','runtime/one_c_queue.json','src/default-cms.json']
before={p:digest(ROOT/p) for p in protected}

with tempfile.TemporaryDirectory(prefix='kamiran-browser-v66-') as temp:
    temp=Path(temp)
    for file in ['server.js','src/access-control.js','src/default-cms.json','src/owner-bootstrap.json','runtime/cms.json','runtime/one_c_queue.json']:
        (temp/file).parent.mkdir(parents=True,exist_ok=True); shutil.copy2(ROOT/file,temp/file)
    # Read-only static content; Windows fallback copies the existing files.
    try: (temp/'public').symlink_to(ROOT/'public',target_is_directory=True)
    except OSError: shutil.copytree(ROOT/'public',temp/'public')
    password='Initial66-'+secrets.token_hex(12);owner_password='Owner66-'+secrets.token_hex(12)
    seed=json.loads((temp/'src/owner-bootstrap.json').read_text());seed['email']='owner-browser@example.test';seed['passwordSalt']=secrets.token_hex(16);seed['passwordHash']=hashlib.scrypt(password.encode(),salt=seed['passwordSalt'].encode(),n=16384,r=8,p=1,dklen=64).hex()
    (temp/'src/owner-bootstrap.json').write_text(json.dumps(seed))
    with socket.socket() as s: s.bind(('127.0.0.1',0)); port=s.getsockname()[1]
    base=f'http://127.0.0.1:{port}'
    env={**os.environ,'PORT':str(port),'PUBLIC_BASE_URL':base,'ONE_C_INTEGRATION_ENABLED':'false','GOOGLE_CLIENT_ID':'','GOOGLE_CLIENT_SECRET':''}
    env.pop('KAMIRAN_SKIP_BOOTSTRAP',None)
    log=open(temp/'server.log','w',encoding='utf8')
    proc=subprocess.Popen(['node','server.js'],cwd=temp,env=env,stdout=log,stderr=log)
    try:
        for _ in range(100):
            try:
                with urllib.request.urlopen(base+'/health',timeout=1) as resp:
                    if resp.status==200: break
            except Exception: time.sleep(.1)
        with sync_playwright() as p:
            executable=os.environ.get('BROWSER_PATH') or shutil.which('chromium') or shutil.which('google-chrome')
            browser=p.chromium.launch(headless=True,**({'executable_path':executable} if executable else {}),args=['--no-sandbox'])
            def context(lang='ru',width=1440):
                c=browser.new_context(viewport={'width':width,'height':1000 if width>600 else 844},reduced_motion='reduce')
                context_languages[c]=lang
                return c
            def attach(page):
                page.on('pageerror',lambda e:errors.append(str(e)))
                transports[page]=LocalTransport(base,page,context_languages.get(page.context))
            def h(page):
                if page not in transports:attach(page)
                return transports[page]
            def api(c):return next(t for pg,t in transports.items() if pg.context==c)
            def loaded(page,url,selector='main'):
                r=h(page).load(url);h(page).wait(selector);page.evaluate('document.fonts.ready');return r
            def shot(page,name,full=False): page.screenshot(path=str(OUT/(name+'.png')),full_page=full)
            def layout(page,name):
                metrics=page.evaluate("""()=>({w:innerWidth,sw:document.documentElement.scrollWidth,images:[...document.images].filter(i=>i.offsetParent&&i.complete&&!i.naturalWidth).map(i=>i.src),header:document.querySelector('.site-header')?.getBoundingClientRect().toJSON()})""")
                record(name+' no horizontal overflow',metrics['sw']<=metrics['w']+1,metrics)
                record(name+' no broken visible images',not metrics['images'],metrics['images'])
            def register(page,first,last,email,passw):
                loaded(page,'/register','#registerForm');page.fill('#registerFirst',first);page.fill('#registerLast',last);page.fill('#registerForm [name=email]',email);page.fill('#registerForm [name=password]',passw);page.click('#registerForm button');h(page).wait('#profileForm');page.wait_for_timeout(200)
            def login(page,email,passw,expect_selector):
                loaded(page,'/login','#loginForm');page.fill('#loginForm [name=email]',email);page.fill('#loginForm [name=password]',passw);page.click('#loginForm button');h(page).wait(expect_selector)
            guest=context();page=guest.new_page();attach(page)
            for lang in ['tm','ru','en']:
                for width in [1440,768,390,320]:
                    page.set_viewport_size({'width':width,'height':900 if width>600 else 844});loaded(page,'/login','#loginForm');page.evaluate('(l)=>localStorage.setItem("kamiran_lang",l)',lang);loaded(page,'/login','#loginForm')
                    record(f'Login {lang}/{width}: one normal password form',page.locator('#loginForm').count()==1 and page.locator('#adminLoginForm').count()==0)
                    record(f'Login {lang}/{width}: registration action visible',page.locator('.auth-register-action').is_visible());layout(page,f'Login {lang}/{width}')
                    if width in [1440,390]:shot(page,f'login-{lang}-{width}')
                    page.click('.auth-register-action');page.wait_for_selector('#registerForm')
                    required=page.locator('#registerForm [required]').evaluate_all('(xs)=>xs.map(x=>x.name)')
                    record(f'Registration {lang}/{width}: required identity',set(required)=={'firstName','lastName','email','password'},required);layout(page,f'Register {lang}/{width}')
                    if width in [1440,390]:shot(page,f'register-{lang}-{width}')
                    loaded(page,'/')
                    record(f'Guest {lang}/{width}: no test links',page.locator('a[href^="/tests"]').count()==0)
                    layout(page,f'Home {lang}/{width}')
                    if lang=='ru' and width==1440:shot(page,'home-guest-ru-1440')
            # Prove TM default independently of the screenshot language.
            clean=browser.new_context();cp=clean.new_page();loaded(cp,'/login','#loginForm');record('First visit language TM',cp.locator('html').get_attribute('lang')=='tm');clean.close()
            page.set_viewport_size({'width':1440,'height':1000});page.evaluate('localStorage.setItem("kamiran_lang","ru")')
            learner=context();lp=learner.new_page();attach(lp)
            passw='Browser66-'+secrets.token_hex(10);register(lp,'Мурад','Атаев','student-browser@example.test',passw)
            record('Manual registration displays full name in header',lp.locator('.account-full-name').inner_text()=='Мурад Атаев')
            record('Ordinary dashboard hides tests and CMS',lp.locator('a[href^="/tests"],a[href="/admin"]').count()==0)
            layout(lp,'Student profile desktop');shot(lp,'profile-student-ru-1440')
            uid=api(learner).get(base+'/api/auth/status').json()['user']['id']
            lp.set_viewport_size({'width':390,'height':844});loaded(lp,'/');layout(lp,'Signed-in mobile 390');record('Full name visible in mobile header',lp.locator('.account-full-name').is_visible());shot(lp,'home-student-ru-390')
            lp.set_viewport_size({'width':320,'height':844});layout(lp,'Signed-in mobile 320')
            response=h(lp).load('/tests');record('Student direct URL denied',response.status==403)
            owner=context();op=owner.new_page();attach(op)
            login(op,seed['email'],password,'#passwordForm');record('Owner initially enters password replacement',op.locator('#newPassword').is_visible());shot(op,'owner-first-login-ru-1440')
            op.fill('#currentPassword',password);op.fill('#newPassword',owner_password);op.click('#passwordForm button');h(op).wait('.admin-shell');record('Same login leads to CMS after setup','/admin' in h(op).current_url())
            op.click('[data-tab=users]');op.wait_for_selector('.account-users-table');record('Owner can manage users',op.locator('[data-user]').count()>=2)
            row=op.locator('[data-user="'+uid+'"]');row.locator('[data-user-role]').select_option('teacher');row.locator('[data-user-save]').click();row.locator('[data-user-result]').filter(has_text='Сохранено').wait_for()
            record('UI teacher role immediately saved',api(learner).get(base+'/api/auth/status').json()['user']['role']=='teacher');shot(op,'admin-users-ru-1440')
            lp.set_viewport_size({'width':1440,'height':1000});loaded(lp,'/tests');lp.wait_for_selector('.photo-test-card');record('Teacher sees test cards',lp.locator('.photo-test-card').count()>0);layout(lp,'Teacher tests desktop');shot(lp,'tests-teacher-ru-1440')
            record('Teacher still has no CMS rights',api(learner).get(base+'/api/admin/export').status==403)
            lp.set_viewport_size({'width':390,'height':844});loaded(lp,'/tests');layout(lp,'Teacher tests mobile');shot(lp,'tests-teacher-ru-390')
            # Ordinary logout and common-login redirect for teacher.
            api(learner).post(base+'/api/auth/logout',data={});login(lp,'student-browser@example.test',passw,'.photo-test-card');record('Teacher common login opens tests','/tests' in h(lp).current_url())
            # Moderator UI boundaries.
            moderator=context();mp=moderator.new_page();attach(mp);register(mp,'Анна','Петрова','moderator-browser@example.test',passw)
            mid=api(moderator).get(base+'/api/auth/status').json()['user']['id']
            r=api(owner).post(base+'/api/admin/users/save',data={'id':mid,'firstName':'Анна','lastName':'Петрова','role':'moderator','enabled':True});record('Owner granted moderator',r.status==200)
            loaded(mp,'/admin','.admin-shell');record('Moderator sidebar hides user/settings controls',mp.locator('[data-tab=users],[data-tab=settings]').count()==0);record('Moderator sidebar has tests',mp.locator('[data-tab=tests]').count()==1);shot(mp,'moderator-cms-ru-1440')
            # Downgrade is enforced without logging out the staff account.
            r=api(owner).post(base+'/api/admin/users/save',data={'id':uid,'firstName':'Мурад','lastName':'Атаев','role':'student','enabled':True});record('Owner downgraded teacher',r.status==200)
            loaded(lp,'/');record('Downgraded user no test links',lp.locator('a[href^="/tests"]').count()==0);record('Downgraded user API blocked',api(learner).get(base+'/api/tests').status==403)
            # Long name + all language variants fit header/mobile after registration.
            api(learner).post(base+'/api/auth/profile',data={'firstName':'Александр Александрович','lastName':'Константинопольский','email':'student-browser@example.test'})
            for width in [1920,1440,1200,1024,768,390,320]:
                lp.set_viewport_size({'width':width,'height':900 if width>600 else 844});loaded(lp,'/');layout(lp,f'Long identity header {width}')
            lp.set_viewport_size({'width':390,'height':844});loaded(lp,'/dashboard','#profileForm');shot(lp,'profile-student-mobile-390')
            # Final owner login with personal password lands directly in CMS, no second login field.
            api(owner).post(base+'/api/auth/logout',data={});login(op,seed['email'],owner_password,'.admin-shell');record('Returning owner goes straight to admin through common login','/admin' in h(op).current_url())
            record('No JavaScript runtime errors',not errors,errors)
            browser.close()
        record('Browser suite did not change installed runtime',before=={p:digest(ROOT/p) for p in protected})
        report={'status':'PASS','time':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'checks':len(checks),'results':checks,'javascriptErrors':errors,'screenshots':sorted(x.name for x in OUT.glob('*.png')),'note':'Headless Chromium via local HTTP transport adapter: actual Node HTML/CSS/JS/API/images; only browser URL/storage/cookie transport adapted. No native top-level browser navigation, live Google handshake, physical phones or Safari.'}
        (ROOT/'docs/BROWSER_ACCOUNTS_V66.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
        print(f'Browser accounts/UI: PASS ({len(checks)} checks; {len(report["screenshots"])} screenshots).')
    finally:
        if proc: proc.terminate();proc.wait(timeout=10)
        log.close()
