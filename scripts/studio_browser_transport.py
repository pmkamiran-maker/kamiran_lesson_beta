"""Test-only wrapper: uses real Node HTML/API responses, without navigating blocked local origins.
Iframe HTML is rendered by set_content for the visual harness. Native iframe
navigation and cross-window postMessage are not certified by this harness.
"""
import sys,json
from urllib.parse import urlsplit
from local_browser_transport import LocalTransport
class StudioTransport(LocalTransport):
 def preview(self):
  iframe=self.page.locator('#builderFrame')
  if not iframe.count():return
  src=iframe.get_attribute('src');u=urlsplit(src)
  code,heads,data=self.read(src)
  if code!=200:raise AssertionError('Preview route returned '+str(code))
  frame=iframe.element_handle().content_frame()
  shim='''<base href="http://kamiran.test/"><script>
window.__qaPath=PATH;window.__qaSearch=SEARCH;window.__qaOrigin="http://kamiran.test";
window.__qaStorage=new Map([["kamiran_lang","ru"]]);window.__qaPendingNavigation=null;
Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>window.__qaStorage.get(k)||null,setItem:(k,v)=>window.__qaStorage.set(k,String(v))}});
Object.defineProperty(document,'cookie',{configurable:true,get:()=>"",set:v=>{}});
window.__qaNavigate=href=>{window.__qaPendingNavigation=href;};
history.pushState=(state,title,href)=>{const u=new URL(href,window.__qaOrigin);window.__qaPath=u.pathname;window.__qaSearch=u.search;};history.replaceState=history.pushState;
</script>'''.replace('PATH',json.dumps(u.path)).replace('SEARCH',json.dumps('?'+u.query))
  frame.set_content(data.decode().replace('<head>','<head>'+shim),wait_until='load')
  frame.wait_for_selector('.site-header',timeout=15000)
  return frame
