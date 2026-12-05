#!/usr/bin/env python3
"""Read-only browser regression suite for KÄMIRAN v65.

Requires Python + Playwright + Chromium. Uses a real Node server and its actual
HTML, CSS, JavaScript, API responses and local photographs; never substitutes CMS
fixtures. Normally navigates directly. --transport adapter is available in
sandbox environments that prohibit top-level navigation: only browser URL and
storage access are adapted, not layout/application behaviour. Zoom cases measure
CSS viewport reflow, not physical Chrome Ctrl+Plus or device pinch zoom.
"""
from __future__ import annotations
import argparse, asyncio, datetime, hashlib, json, os, shutil, socket
import subprocess, sys, time, urllib.request, urllib.error
from pathlib import Path
from urllib.parse import urlsplit
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs' / 'screenshots' / 'v65'
REPORT = ROOT / 'docs' / 'RESPONSIVE_AUDIT_V65.json'

GEOMETRY = r'''() => {
 const rect=e=>{if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x,y:b.y,right:b.right,bottom:b.bottom,width:b.width,height:b.height}};
 const visible=e=>e&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden'&&e.getBoundingClientRect().height>0;
 const one=s=>rect(document.querySelector(s));
 const all=s=>[...document.querySelectorAll(s)].filter(visible).map(rect);
 const h=document.querySelector('.site-header'), hero=document.querySelector('[data-hero-slider]');
 const copy=document.querySelector('.hero-slide.active .hero-slide-copy');
 const nav=document.querySelector('.main-nav');
 const first=document.querySelector('main')?.firstElementChild;
 const elements=copy?[copy.querySelector('.hero-kicker'),copy.querySelector('h1'),copy.querySelector('p'),...copy.querySelectorAll('.btn'),copy.querySelector('.hero-trust-row')].filter(visible):[];
 const ranges=elements.flatMap(e=>[...e.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim()).flatMap(n=>{const r=document.createRange();r.selectNodeContents(n);return [...r.getClientRects()].map(b=>({x:b.x,y:b.y,right:b.right,bottom:b.bottom,width:b.width,height:b.height}))}));
 const overflow=[...document.querySelectorAll('main *, .site-footer *')].filter(visible).filter(e=>{const b=e.getBoundingClientRect();return b.right>innerWidth+2||b.x<-2}).slice(0,8).map(e=>e.tagName+'.'+e.className);
 return {viewport:{width:innerWidth,height:innerHeight},scrollY,scrollWidth:document.documentElement.scrollWidth,
   header:rect(h), first:rect(first), hero:rect(hero), copy:rect(copy),title:one('.hero-slide.active h1'),
   controls:one('.hero-slider-controls'), active:document.querySelector('.hero-slide.active')?.dataset.heroSlide,
   elements:elements.map(rect),textRanges:ranges, headerItems:all('.header-inner>.brand,.header-inner>.main-nav,.header-inner>.header-actions'),
   actions:all('.header-actions>a,.header-actions>button,.header-actions>.lang-switch'),
   navItems:visible(nav)?all('.main-nav .nav-link'):[], menuVisible:visible(document.querySelector('[data-action=menu]')),
   languages:all('.header-actions [data-lang]').length, overflow,
   brokenImages:[...document.images].filter(visible).filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.getAttribute('src')),
   loadedImages:[...document.images].filter(visible).filter(i=>i.naturalWidth>0).length,
   cards:['.course-card','.material-card','.test-card','.news-card'].flatMap(selector=>[...document.querySelectorAll(selector)].slice(0,12).map(e=>({selector,rect:rect(e),cta:rect(e.querySelector('.btn, .card-link'))})))
 };
}'''

def digest_inputs():
    paths = ['server.js','public/js/app.js','public/js/admin.js','public/css/kamiran-premium.css','public/css/kamiran-responsive.css','runtime/cms.json','runtime/one_c_queue.json']
    return {p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in paths}

def read_http(base, path, method='GET', data=None, headers=None):
    request=urllib.request.Request(base+path,data=data,method=method,headers=headers or {})
    try: response=urllib.request.urlopen(request,timeout=30)
    except urllib.error.HTTPError as exc: response=exc
    with response:
        return response.status,response.headers.get('Content-Type','application/octet-stream'),response.read()

class Runner:
    def __init__(self,args,base,browser):
        self.args,self.base,self.browser=args,base,browser
        self.errors=[];self.states=[];self.routes=[];self.interactions=[];self.screenshots=[]
        self.browser_errors=[];self.transport=args.transport;self.transport_note='Actual Node HTML/CSS/JS/API delivered through a local HTTP transport adapter; only browser URL/storage access is adapted. Not native Chrome zoom.' if args.transport=='adapter' else ''
    def require(self,condition,message):
        if not condition:self.errors.append(message)
    async def page(self,lang='tm',path='/',width=1440,height=1000,motion='reduce',mobile=False):
        context=await self.browser.new_context(viewport={'width':width,'height':height},reduced_motion=motion,device_scale_factor=2 if mobile else 1,is_mobile=mobile,has_touch=mobile)
        page=await context.new_page()
        page.on('pageerror',lambda e:self.browser_errors.append(str(e)))
        page.on('console',lambda m:self.browser_errors.append(m.text) if m.type=='error' else None)
        if self.transport=='auto':
            try:
                await page.goto(self.base+'/health',wait_until='domcontentloaded',timeout=10000)
                self.transport='native'
            except Exception as exc:
                if 'ERR_BLOCKED_BY_ADMINISTRATOR' not in str(exc):raise
                self.transport='adapter'
                self.transport_note='Top-level navigation is blocked by the sandbox. Browser layout tests use the actual Node HTML/resources through a local HTTP transport adapter. This is not native Chrome zoom testing.'
                await context.close()
                return await self.page(lang,path,width,height,motion,mobile)
        if self.transport=='adapter':
            async def intercept(route):
                url=urlsplit(route.request.url)
                relative=url.path+('?' + url.query if url.query else '')
                if url.hostname!='kamiran.test':
                    await route.abort();return
                status,ct,body=await asyncio.to_thread(read_http,self.base,relative,route.request.method,route.request.post_data_buffer,{'Content-Type':route.request.headers.get('content-type','application/json')})
                if url.path=='/js/app.js':
                    # URL/storage are the only substitutions: CSS/DOM/CMS remain original.
                    code=body.decode('utf-8').replace('location.pathname','window.__qaPath').replace('location.search','window.__qaSearch').replace('location.origin','window.__qaOrigin')
                    body=code.encode('utf-8')
                await route.fulfill(status=status,content_type=ct,body=body)
            await page.route('**/*',intercept)
            status,ct,shell=await asyncio.to_thread(read_http,self.base,path)
            split=urlsplit(path)
            shim='<base href="http://kamiran.test/"><script>window.__qaPath='+json.dumps(split.path)+';window.__qaSearch='+json.dumps('?' + split.query if split.query else '')+';window.__qaOrigin="http://kamiran.test";const bag=new Map('+json.dumps([['kamiran_lang',lang]] if lang else [])+');Object.defineProperty(window,"localStorage",{configurable:true,value:{getItem:k=>bag.get(k)||null,setItem:(k,v)=>bag.set(k,String(v)),removeItem:k=>bag.delete(k)}});history.pushState=(s,t,u)=>{const url=new URL(u,window.__qaOrigin);window.__qaPath=url.pathname;window.__qaSearch=url.search};</script>'
            await page.set_content(shell.decode('utf-8').replace('<head>','<head>'+shim),wait_until='load')
        else:
            await context.add_init_script("localStorage.setItem('kamiran_lang',"+json.dumps(lang or 'tm')+");")
            await page.goto(self.base+path,wait_until='load')
        await page.wait_for_selector('.site-header',timeout=20000)
        await page.evaluate('document.fonts.ready')
        return context,page
    async def settle(self,page):
        await page.evaluate("document.documentElement.style.scrollBehavior='auto';window.scrollTo({top:0,left:0,behavior:'instant'})")
        await page.wait_for_timeout(45)
    def validate(self,m,label,hero=True):
        self.require(m['scrollWidth']<=m['viewport']['width']+1,label+': horizontal document overflow '+str(m['overflow']))
        self.require(m['languages']==3,label+': language switch not visible')
        for key in ['headerItems','actions','navItems']:
            seq=m[key]
            for left,right in zip(seq,seq[1:]):self.require(left['right']<=right['x']+1,label+': header overlap '+key)
            for b in seq:self.require(b['right']<=m['viewport']['width']+1 and b['x']>=-1,label+': header extends outside viewport '+key)
        if hero:
            h,c=m['hero'],m['controls']
            self.require(bool(h and c and m['title']),label+': hero elements missing')
            if not h or not c:return
            self.require(h['y']>=m['header']['bottom']-1,label+': header overlaps hero')
            self.require(m['title']['y']>=m['header']['bottom']+15,label+': insufficient top inset')
            for b in m['elements']+m['textRanges']:
                self.require(b['y']>=h['y']-1 and b['bottom']<=c['y']+1,label+': content clipped or overlaps controls')
                self.require(b['x']>=h['x']-1 and b['right']<=h['right']+1,label+': text outside hero')
            self.require(c['bottom']<=h['bottom']+1,label+': controls outside hero')
        self.require(not m['brokenImages'],label+': broken images '+str(m['brokenImages']))
    async def shot(self,page,name,selector=None,full=False):
        await self.settle(page)
        # Decode visible photographs; do not change the source, resolution or layout.
        await page.evaluate("Promise.all([...document.images].filter(i=>i.getBoundingClientRect().top<innerHeight).map(i=>i.decode().catch(()=>{})))")
        if selector:await page.locator(selector).screenshot(path=str(OUT/name))
        else:await page.screenshot(path=str(OUT/name),full_page=full)
        self.screenshots.append(name)
    async def matrix(self):
        sizes=[(320,740),(360,800),(375,812),(390,844),(414,896),(480,850),(640,850),(768,1024),(820,1180),(992,800),(1024,768),(1180,820),(1280,900),(1281,900),(1366,768),(1440,1000),(1650,900),(1920,1080),(2560,1400),(3840,2160),
               (1536,864),(1097,617),(960,540),(844,390)]
        for lang in ['tm','ru','en']:
            context,page=await self.page(lang)
            print('Matrix',lang,flush=True)
            for width,height in sizes:
                await page.set_viewport_size({'width':width,'height':height})
                await self.settle(page)
                heights=[]
                for i in range(5):
                    await page.locator('[data-hero-dot="'+str(i)+'"]').evaluate('(e)=>e.click()')
                    await self.settle(page)
                    m=await page.evaluate(GEOMETRY)
                    label=f'{lang} {width}x{height} slide {i+1}'
                    self.validate(m,label)
                    self.require(m['active']==str(i),label+': slide button not working')
                    self.states.append({'case':label,'metrics':m})
                    heights.append(m['hero']['height'])
                self.require(max(heights)-min(heights)<=1,f'{lang} {width}x{height}: height jumps between slides')
                if width in [390,1440]:
                    await page.locator('[data-hero-dot="0"]').evaluate('(e)=>e.click()')
                    await self.shot(page,f'home-{lang}-{width}.png')
                    if width==1440 and lang=='ru':
                        for i in range(1,5):
                            await page.locator(f'[data-hero-dot="{i}"]').evaluate('(e)=>e.click()')
                            await self.shot(page,f'hero-ru-slide-{i+1}.png')
                if width==768 and lang=='ru':
                    await page.locator('[data-hero-dot="0"]').evaluate('(e)=>e.click()')
                    await self.shot(page,'home-ru-tablet.png')
            await context.close()
    async def inner_pages(self):
        cms=json.loads(read_http(self.base,'/api/cms')[2])
        article='/news/'+str(cms['news'][0]['id'])
        paths=['/catalog','/courses/c01','/materials','/tests','/certificates','/company','/news',article,'/contacts','/login','/register','/dashboard']
        for lang in ['tm','ru','en']:
            context,page=await self.page(lang)
            print('Routes',lang,flush=True)
            for path in paths:
                # Exercise the actual SPA navigate/bind/cleanup path, not a CMS fixture.
                await page.evaluate("path=>{const a=document.createElement('a');a.href=path;a.dataset.link='';document.body.append(a);const existing=[...document.querySelectorAll('a[data-link]')].find(x=>x!==a);existing.setAttribute('href',path);existing.click();a.remove()}",path)
                await page.wait_for_timeout(60)
                for width,height in [(390,844),(768,1024),(1440,1000)]:
                    await page.set_viewport_size({'width':width,'height':height});await self.settle(page)
                    m=await page.evaluate(GEOMETRY);label=f'{path} {lang} {width}'
                    self.validate(m,label,hero=False)
                    self.routes.append({'case':label,'metrics':m})
                    if lang=='ru' and width in [390,1440] and path in ['/catalog','/courses/c01','/materials','/tests','/certificates','/company','/news','/contacts']:
                        name=path.strip('/').replace('/','-')+'-ru-'+str(width)+'.png'
                        await self.shot(page,name)
            await context.close()
    async def behaviours(self):
        print('Interactions / real 10-second timer',flush=True)
        context,page=await self.page(None,width=390,height=844,motion='reduce')
        self.require(await page.evaluate('document.documentElement.lang')=='tm','first visit is not TM')
        await page.locator('[data-action=menu]').click()
        await page.wait_for_timeout(100)
        self.require(await page.locator('#mobileMenu').evaluate('(e)=>!e.inert&&e.classList.contains("open")'),'mobile menu does not open')
        await self.shot(page,'menu-tm-mobile.png')
        await page.keyboard.press('Shift+Tab')
        self.require(await page.locator('#mobileMenu').evaluate('(e)=>e.contains(document.activeElement)'),'mobile menu focus escapes')
        await page.keyboard.press('Escape')
        self.require(await page.locator('#mobileMenu').evaluate('(e)=>e.inert&&!e.classList.contains("open")'),'Escape does not close menu')
        self.require(await page.locator('[data-action=menu]').evaluate('(e)=>e===document.activeElement'),'menu focus not restored')
        await page.locator('[data-hero-dot="3"]').evaluate('(e)=>e.click()')
        for lang in ['ru','en','tm']:
            await page.locator(f'.header-actions [data-lang="{lang}"]').click();await self.settle(page)
            self.require(await page.evaluate('document.documentElement.lang')==lang,'language switch '+lang+' failed')
            self.require(await page.locator('.hero-slide.active').get_attribute('data-hero-slide')=='3','language switch resets current slide')
            self.require(await page.evaluate("localStorage.getItem('kamiran_lang')")==lang,'language not saved')
        await page.evaluate('window.scrollTo({top:400,behavior:"instant"})');await page.wait_for_timeout(75)
        y=await page.evaluate('scrollY')
        await page.locator('.header-actions [data-lang="ru"]').click();await page.wait_for_timeout(80)
        self.require(abs(await page.evaluate('scrollY')-y)<=2,'locale switch resets scroll position')
        top=await page.locator('.site-header').evaluate('(e)=>e.getBoundingClientRect().top')
        self.require(abs(top)<=1,'sticky header not at top after scrolling')
        await page.locator('[data-action=menu]').click()
        await page.set_viewport_size({'width':1440,'height':1000});await page.wait_for_timeout(80)
        self.require(await page.locator('#mobileMenu').evaluate('(e)=>e.inert'),'drawer remains open after desktop resize')
        await self.settle(page)
        await page.wait_for_timeout(10100)
        self.require(await page.locator('.hero-slide.active').get_attribute('data-hero-slide')=='3','reduced motion did not disable rotation')
        self.interactions+=['TM first visit','mobile menu open/close/Escape','focus trap and focus restore','live language switching and localStorage','current slide kept during language switch','scroll position kept during language switch','sticky header after scroll','drawer closes on desktop resize','reduced-motion disables autoplay']
        await context.close()
        context,page=await self.page('tm',width=390,height=844,mobile=True)
        await self.settle(page)
        self.validate(await page.evaluate(GEOMETRY),'mobile Chromium touch emulation 390')
        await page.locator('[data-action=menu]').tap()
        self.require(await page.locator('#mobileMenu').evaluate('(e)=>!e.inert'),'touch menu open failed')
        await page.locator('[data-action=menu-close]').tap()
        self.require(await page.locator('#mobileMenu').evaluate('(e)=>e.inert'),'touch menu close failed')
        await page.locator('[data-hero-next]').tap()
        self.require(await page.locator('.hero-slide.active').get_attribute('data-hero-slide')=='1','touch next arrow failed')
        await page.set_viewport_size({'width':844,'height':390});await self.settle(page)
        self.validate(await page.evaluate(GEOMETRY),'mobile Chromium landscape 844x390')
        self.interactions+=['mobile Chromium touch menu and slider','mobile Chromium landscape reflow']
        await context.close()
        context,page=await self.page('ru',motion='no-preference')
        await page.mouse.move(0,0);await page.evaluate('document.activeElement.blur()')
        self.require(await page.locator('[data-hero-slider]').get_attribute('data-interval')=='10000','interval not 10000')
        await page.wait_for_timeout(500)
        self.require(await page.locator('.hero-slide.active').get_attribute('data-hero-slide')=='0','slider did not start at first slide')
        await page.wait_for_timeout(10100)
        self.require(await page.locator('.hero-slide.active').get_attribute('data-hero-slide')=='1','10-second autoplay did not advance one slide')
        await page.locator('.hero-slide.active h1').hover();await page.wait_for_timeout(10200)
        self.require(await page.locator('.hero-slide.active').get_attribute('data-hero-slide')=='1','hover pause failed')
        await page.locator('[data-hero-next]').click();await page.wait_for_timeout(850)
        self.require(await page.locator('.hero-slide.active').get_attribute('data-hero-slide')=='2','next arrow failed')
        await page.locator('[data-hero-prev]').click();await page.wait_for_timeout(850)
        self.require(await page.locator('.hero-slide.active').get_attribute('data-hero-slide')=='1','previous arrow failed')
        await page.locator('[data-hero-pause]').click()
        await page.mouse.move(0,0);await page.evaluate('document.activeElement.blur()');await page.wait_for_timeout(10200)
        self.require(await page.locator('.hero-slide.active').get_attribute('data-hero-slide')=='1','explicit pause failed')
        await page.locator('[data-hero-pause]').click()
        await page.mouse.move(0,0);await page.evaluate('document.activeElement.blur()');await page.wait_for_timeout(10200)
        self.require(await page.locator('.hero-slide.active').get_attribute('data-hero-slide')=='2','resume failed')
        self.interactions+=['actual 10000ms autoplay','hover pause for >10s','previous/next arrows','explicit pause for >10s','resume after explicit pause']
        await context.close()
    async def run(self):
        await self.matrix();await self.inner_pages();await self.behaviours()
        self.require(not self.browser_errors,'Browser console/page errors: '+str(self.browser_errors))
        for w in {x['metrics']['viewport']['width'] for x in self.states}:
            group=[x['metrics']['header']['height'] for x in self.states if x['metrics']['viewport']['width']==w]
            self.require(max(group)-min(group)<=1,'header height differs by language at '+str(w))
        report={'release':'65.0.0','createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'browser':self.browser.version,
          'transport':self.transport,'transportNote':self.transport_note,'inputsSha256':digest_inputs(),
          'zoomMethod':'Equivalent CSS viewport reflow at 50%, 75%, 100%, 125%, 150%, 175%, 200% of 1920px. Not native Chrome Ctrl+Plus or pinch zoom.',
          'heroStates':len(self.states),'routeStates':len(self.routes),'interactionChecks':self.interactions,
          'screenshots':self.screenshots,'errors':self.errors,'consoleErrors':self.browser_errors,
          'status':'PASS' if not self.errors else 'FAIL','hero':self.states,'routes':self.routes}
        REPORT.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
        print(report['status'],len(self.states),'hero states,',len(self.routes),'route states,',len(self.interactions),'interactions',flush=True)
        for e in self.errors:print('FAIL:',e,flush=True)
        return not self.errors

async def main(args):
    OUT.mkdir(parents=True,exist_ok=True)
    proc=None;log=None
    try:
        base=args.base_url
        if not base:
            with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
            base=f'http://127.0.0.1:{port}'
            env=dict(os.environ,PORT=str(port),PUBLIC_BASE_URL=base,ONE_C_INTEGRATION_ENABLED='false')
            log=open(ROOT/'docs'/'V65_BROWSER_SERVER.log','w',encoding='utf-8')
            proc=subprocess.Popen(['node','server.js'],cwd=ROOT,env=env,stdout=log,stderr=subprocess.STDOUT)
            for _ in range(100):
                try:read_http(base,'/health');break
                except Exception:await asyncio.sleep(.1)
            else:raise RuntimeError('Node server did not start')
        async with async_playwright() as pw:
            executable=args.chromium or os.environ.get('CHROMIUM_PATH') or shutil.which('chromium') or shutil.which('google-chrome')
            browser=await pw.chromium.launch(executable_path=executable,args=['--no-sandbox','--disable-dev-shm-usage'])
            try:success=await Runner(args,base,browser).run()
            finally:await browser.close()
        return 0 if success else 1
    finally:
        if proc:proc.terminate();proc.wait(timeout=10)
        if log:log.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base-url',default=None)
    parser.add_argument('--transport',choices=['auto','native','adapter'],default='auto')
    parser.add_argument('--chromium',default=None)
    sys.exit(asyncio.run(main(parser.parse_args())))
