"""Test-only transport: real Node HTML/API and real postMessage between two frames.
set_content replaces native document navigation because local navigation is blocked
in the testing environment. The two inherited about:blank frames have opaque
origins, so ONLY the in-memory test script transport substitutes message origins.
Production JS is never changed on disk, and authentication/authorization run on Node.
"""
import sys,json
from urllib.parse import urlsplit
from pathlib import Path
from playwright.sync_api import sync_playwright

from local_browser_transport import LocalTransport
class VisualTransport(LocalTransport):
 def route(self,route):
  u=urlsplit(route.request.url)
  if u.hostname!='kamiran.test':return route.abort()
  url=u.path+('?' +u.query if u.query else '')
  headers={k:v for k,v in route.request.headers.items() if k.lower() in ['content-type','x-filename','range']}
  cacheable=route.request.method=='GET' and u.path.startswith('/img/external/')
  cache=getattr(self,'asset_cache',{});self.asset_cache=cache
  if cacheable and u.path in cache:
   code,heads,body=cache[u.path]
  else:
   code,heads,body=self.read(url,route.request.method,route.request.post_data_buffer,headers)
   if cacheable and code==200:cache[u.path]=(code,heads,body)
  if u.path in ['/js/app.js','/js/admin.js','/js/visual-builder.js','/js/visual-canvas.js']:
   t=body.decode().replace('event.origin!==location.origin','event.origin!=="null"').replace('e.origin!==location.origin','e.origin!=="null"')
   # Same-origin postMessage now operates between inherited opaque about:blank test documents.
   t=t.replace('},location.origin);','},"*");')
   t=t.replace('src="${esc(frameUrl())}"','src="about:blank" data-qa-src="${esc(frameUrl())}"')
   t=t.replace("$('#builderFrame').src=frameUrl()","$('#builderFrame').dataset.qaSrc=frameUrl()")
   t=t.replace('location.pathname','window.__qaPath').replace('location.search','window.__qaSearch').replace('location.origin','window.__qaOrigin').replace('location.assign(','window.__qaNavigate(').replace('location.replace(','window.__qaNavigate(')
   body=t.encode()
  response_headers={k:v for k,v in heads.items() if k.lower() in ['content-type','content-range','accept-ranges','cache-control','content-disposition']}
  route.fulfill(status=code,headers=response_headers,body=body)
 def preview(self):
  iframe=self.page.locator('#builderFrame');src=iframe.get_attribute('data-qa-src');u=urlsplit(src)
  iframe.evaluate('(old)=>{const n=old.cloneNode(false);n.src="about:blank";old.replaceWith(n)}');iframe=self.page.locator('#builderFrame')
  code,heads,body=self.read(src)
  assert code==200,(src,code)
  shim='''<base href="http://kamiran.test/"><script>window.__qaPath=PATH;window.__qaSearch=SEARCH;window.__qaOrigin="http://kamiran.test";
window.__qaStorage=new Map([["kamiran_lang","ru"]]);window.__qaPendingNavigation=null;
Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>window.__qaStorage.get(k)||null,setItem:(k,v)=>window.__qaStorage.set(k,String(v))}});
Object.defineProperty(document,'cookie',{configurable:true,get:()=>"",set:v=>{}});
window.__qaNavigate=href=>{window.__qaPendingNavigation=href;};
history.pushState=(state,title,href)=>{const u=new URL(href,window.__qaOrigin);window.__qaPath=u.pathname;window.__qaSearch=u.search;};history.replaceState=history.pushState;</script>'''.replace('PATH',json.dumps(u.path)).replace('SEARCH',json.dumps('?'+u.query))
  frame=iframe.element_handle().content_frame();frame.set_content(body.decode().replace('<head>','<head>'+shim),wait_until='load')
  frame.wait_for_selector('.site-header');self.page.wait_for_selector('#vbLoading',state='hidden',timeout=12000)
  return frame
