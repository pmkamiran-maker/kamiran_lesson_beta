#!/usr/bin/env python3
"""Browser click-smoke for the v64 CMS external-photo media constructor (release verification only)."""
from __future__ import annotations
import asyncio, json, mimetypes
from pathlib import Path
from urllib.parse import unquote, urlparse
from playwright.async_api import async_playwright

ROOT=Path(__file__).resolve().parents[1]
PUBLIC=ROOT/'public'
OUT=ROOT/'docs'/'screenshots'/'v64'
OUT.mkdir(parents=True,exist_ok=True)
CMS=json.loads((ROOT/'runtime'/'cms.json').read_text(encoding='utf-8'))
CSS=(PUBLIC/'css'/'kamiran-premium.css').read_text(encoding='utf-8')
ADMIN=(PUBLIC/'js'/'admin.js').read_text(encoding='utf-8')
# The release browser harness uses page.set_content() and therefore an opaque
# origin. Patch storage calls in the test-only copy so production code remains
# unchanged while the CMS constructor can be exercised deterministically.
ADMIN=ADMIN.replace(
  "const state={cms:null,live:null,history:null,tab:localStorage.getItem('kamiran_admin_tab')||'overview',builderPage:localStorage.getItem('kamiran_builder_page')||'home',hasDraft:false,dirty:false};",
  "const state={cms:null,live:null,history:null,tab:'overview',builderPage:'home',hasDraft:false,dirty:false};"
)
ADMIN=ADMIN.replace("localStorage.setItem('kamiran_admin_tab',state.tab);","")
ADMIN=ADMIN.replace("localStorage.setItem('kamiran_builder_page',state.builderPage);","")

async def main():
  async with async_playwright() as pw:
    browser=await pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
    page=await browser.new_page(viewport={'width':1440,'height':1000})
    async def handler(route):
      u=urlparse(route.request.url); rel=unquote(u.path.lstrip('/')); f=(PUBLIC/rel).resolve()
      if str(f).startswith(str(PUBLIC.resolve())) and f.is_file():
        await route.fulfill(status=200,body=f.read_bytes(),content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
      else: await route.fulfill(status=404,body=b'not found',content_type='text/plain')
    await page.route('**/*',handler)
    errors=[]
    page.on('pageerror',lambda exc: errors.append('page:'+str(exc)))
    page.on('console',lambda msg: errors.append('console:'+msg.text) if msg.type=='error' else None)
    await page.set_content(f'<!doctype html><html lang="ru"><head><base href="http://kamiran.local/"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>{CSS}</style></head><body class="admin-page"><div id="app"></div></body></html>')
    await page.evaluate("""cms=>{
      window.__CMS__=cms;window.__LAST_DRAFT__=null;
      window.fetch=async function(url,opt={}){const u=String(url);let d={ok:true};
        if(u==='/api/admin/check')d={ok:true};
        else if(u.startsWith('/api/admin/cms/draft')&&String(opt.method||'GET').toUpperCase()==='GET')d={ok:true,cms:window.__CMS__,hasDraft:false};
        else if(u==='/api/cms')d=window.__CMS__;
        else if(u==='/api/admin/cms/history')d={ok:true,files:[],auditLog:[]};
        else if(u==='/api/admin/cms/draft'&&String(opt.method||'').toUpperCase()==='POST'){window.__LAST_DRAFT__=JSON.parse(opt.body||'{}');d={ok:true,savedAt:new Date().toISOString()};}
        else if(u==='/api/admin/asset/upload')d={ok:true,src:'/img/generated/ui-smoke-upload.jpg'};
        return new Response(JSON.stringify(d),{status:200,headers:{'Content-Type':'application/json'}});
      };
    }""",CMS)
    await page.add_script_tag(content=ADMIN)
    await page.wait_for_selector('.admin-shell',timeout=30000)
    checks=[]
    async def check(name,condition):
      checks.append({'name':name,'ok':bool(condition)})
      if not condition: raise RuntimeError(name)
    await check('admin shell rendered',await page.locator('.admin-shell').count()==1)
    await page.locator('[data-tab="media"]').click()
    await page.wait_for_selector('.admin-media-library .admin-media-card')
    await check('media library card count',await page.locator('.admin-media-library .admin-media-card').count()==len(CMS.get('mediaLibrary',[])))
    await check('category media editor count',await page.locator('[data-category-media]').count()==len(CMS.get('categories',[])))
    first_alt=page.locator('.admin-media-library .admin-media-card').first.locator('[data-media-alt="ru"]')
    before=await first_alt.input_value();await first_alt.fill(before+' · UI test');await check('media alt editable',(await first_alt.input_value()).endswith('UI test'))
    await page.locator('#saveDraftBtn').click();await page.wait_for_timeout(100)
    await check('draft payload created',await page.evaluate('Boolean(window.__LAST_DRAFT__&&window.__LAST_DRAFT__.cms&&window.__LAST_DRAFT__.cms.mediaLibrary)'))
    for tab,button,label in [('courses','[data-course-edit]','course media control'),('materials','[data-mat-edit]','material media control'),('news','[data-news-edit]','news media control')]:
      await page.locator(f'[data-tab="{tab}"]').click();await page.wait_for_selector(button);await page.locator(button).first.click();await page.wait_for_selector('.admin-modal .admin-media-control');await check(label,await page.locator('.admin-modal .admin-media-control').count()==1);await page.locator('.admin-modal [data-close-modal]').first.click()
    await page.locator('[data-tab="media"]').click();await page.wait_for_selector('.admin-media-library')
    await page.screenshot(path=str(OUT/'admin-media-desktop.png'),full_page=False)
    result={'ok':not errors and all(x['ok'] for x in checks),'checks':checks,'errors':errors}
    (ROOT/'docs'/'ADMIN_UI_SMOKE_V64.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(result,ensure_ascii=False,indent=2))
    await browser.close()
    if not result['ok']: raise SystemExit(1)
if __name__=='__main__':asyncio.run(main())
