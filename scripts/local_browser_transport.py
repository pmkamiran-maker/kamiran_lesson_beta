"""Local test-only HTTP adapter for renderers without top-level navigation.
Serves actual Node responses and preserves real server sessions in a CookieJar.
Only location/history/storage transports are shimmed; application markup,
styles, events, API handlers, and photograph bytes are not replaced.
Does not disable or modify any browser/system policy.
"""
import json, urllib.request, urllib.error, http.cookiejar
from urllib.parse import urlsplit
from types import SimpleNamespace

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl): return None

class LocalTransport:
    def __init__(self,base,page,lang='ru'):
        self.base,self.page=base,page
        self.storage={'kamiran_lang':lang} if lang else {}
        self.jar=http.cookiejar.CookieJar()
        self.opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar),NoRedirect())
        self.loaded=False;self.path='/';self.last_status=200
        page.route('**/*',self.route)
    def read(self,url,method='GET',data=None,headers=None):
        if url.startswith(self.base): url=url[len(self.base):]
        heads=dict(headers or {})
        if isinstance(data,dict):data=json.dumps(data).encode();heads['Content-Type']='application/json'
        elif isinstance(data,str):data=data.encode()
        if method not in ['GET','HEAD']:heads.setdefault('Content-Type','application/json');heads['Origin']=self.base
        req=urllib.request.Request(self.base+url,method=method,data=data,headers=heads)
        try: resp=self.opener.open(req,timeout=30)
        except urllib.error.HTTPError as exc:resp=exc
        with resp: body=resp.read();code=resp.status;headers=resp.headers
        return code,headers,body
    def api(self,url,method='GET',data=None):
        code,headers,body=self.read(url,method,data)
        return SimpleNamespace(status=code,json=lambda:json.loads(body.decode()),headers=headers)
    def get(self,url,**kw): return self.api(url)
    def post(self,url,data=None,**kw):return self.api(url,'POST',data)
    def route(self,route):
        u=urlsplit(route.request.url)
        if u.hostname!='kamiran.test':route.abort();return
        relative=u.path+('?' +u.query if u.query else '')
        request_headers={k:v for k,v in route.request.headers.items() if k.lower() in ['content-type','x-filename','range']}
        code,headers,body=self.read(relative,route.request.method,route.request.post_data_buffer,request_headers)
        if u.path in ['/js/app.js','/js/admin.js']:
            body=body.decode().replace('location.pathname','window.__qaPath').replace('location.search','window.__qaSearch').replace('location.origin','window.__qaOrigin').replace('location.assign(','window.__qaNavigate(').replace('location.replace(','window.__qaNavigate(').encode()
        response_headers={k:v for k,v in headers.items() if k.lower() in ['content-type','content-range','accept-ranges','cache-control','content-disposition']}
        route.fulfill(status=code,headers=response_headers,body=body)
    def load(self,path):
        if self.loaded:
            try:self.storage=self.page.evaluate('Object.fromEntries(window.__qaStorage)')
            except Exception: pass
        code,headers,html=self.read(path);self.last_status=code
        if code in [301,302,303,307,308]: return self.load(headers['Location'])
        u=urlsplit(path);self.path=path
        shim='''<base href="http://kamiran.test/"><script>
window.__qaPath=PATH;window.__qaSearch=SEARCH;window.__qaOrigin="http://kamiran.test";
window.__qaStorage=new Map(STORAGE);window.__qaPendingNavigation=null;
Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>window.__qaStorage.get(k)||null,setItem:(k,v)=>window.__qaStorage.set(k,String(v)),removeItem:k=>window.__qaStorage.delete(k)}});
Object.defineProperty(document,'cookie',{configurable:true,get:()=>"",set:v=>{}});
window.__qaNavigate=href=>{window.__qaPendingNavigation=href;};
history.pushState=(state,title,href)=>{const u=new URL(href,window.__qaOrigin);window.__qaPath=u.pathname;window.__qaSearch=u.search;};
history.replaceState=history.pushState;
document.addEventListener('click',event=>{const a=event.target.closest('a[href]');if(a&&!a.hasAttribute('data-link')&&!a.target&&a.href.startsWith(window.__qaOrigin)){event.preventDefault();window.__qaNavigate(a.getAttribute('href'));}},true);
</script>'''.replace('PATH',json.dumps(u.path)).replace('SEARCH',json.dumps('?' +u.query if u.query else '')).replace('STORAGE',json.dumps(list(self.storage.items())))
        source=html.decode('utf8');source=source.replace('<head>','<head>'+shim) if '<head>' in source else shim+source
        self.page.set_content(source,wait_until='load');self.loaded=True
        return SimpleNamespace(status=code)
    def wait(self,selector,timeout=30000):
        import time
        end=time.monotonic()+timeout/1000
        while time.monotonic()<end:
            pending=self.page.evaluate('window.__qaPendingNavigation||null')
            if pending:self.load(pending);continue
            if self.page.locator(selector).count() and self.page.locator(selector).first.is_visible():return
            self.page.wait_for_timeout(50)
        raise AssertionError('Not rendered: '+selector+'; URL='+self.current_url())
    def current_url(self):return self.page.evaluate('(window.__qaPath||"")+(window.__qaSearch||"")')
