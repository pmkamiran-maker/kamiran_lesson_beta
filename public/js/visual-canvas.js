/* Authenticated preview bridge. Does not run on the public site. */
(function(global){
 'use strict';
 const channel='kamiran-canvas-v71';
 let api=null,installed=false,selected='',editing=true,announced=false,drag=null;
 const safeKeys=['sections','pages','navigation','settings','theme','pageMeta','categories','courses','materials','news','tests','mediaLibrary','uiLabels'];
 const norm=t=>String(t||'').replace(/\s+/g,' ').trim();
 function enabled(){const s=api?.state();return !!(s?.user?.permissions?.fullCms&&s.query.get('preview')==='draft'&&s.query.get('studio')==='1'&&s.query.get('visual')==='1'&&global.parent!==global);}
 function send(data){if(enabled())global.parent.postMessage({channel,...data},location.origin);}
 function identify(){const s=api.state();
  document.querySelectorAll('[data-section-id]').forEach(node=>{
   const row=s.cms.sections.find(x=>x.id===node.dataset.sectionId);if(!row)return;
   const texts=[],images=[];
   function visit(obj,path=[]){if(!obj||typeof obj!=='object')return;for(const [k,v]of Object.entries(obj)){
     if(['style','data','imageSource','imageUsage','imageAlt','audience','editorLabel'].includes(k))continue;
     const p=path.concat(Array.isArray(obj)?Number(k):k);
     if(k==='image'&&typeof v==='string'&&v){images.push({p,value:v});continue;}
     if(['title','subtitle','body','text','label','eyebrow','value'].includes(k)&&(typeof v==='string'||v&&typeof v==='object'&&!Array.isArray(v)&&['tm','ru','en'].some(l=>typeof v[l]==='string'))){texts.push({p,value:norm(api.localized(v)),plain:k==='value'});continue;}
     if(v&&typeof v==='object')visit(v,p);
    }}visit(row);
   node.querySelectorAll('h1,h2,h3,h4,p,.hero-kicker,.stat strong,.stat span,.btn,.text-link,figcaption').forEach(el=>{
    const content=norm(el.textContent);const match=texts.find(t=>t.value&&content===t.value);if(match){el.dataset.v71Text=JSON.stringify(match.p);el.dataset.v71Plain=match.plain?'1':'0';el.title='Двойной щелчок — редактировать текст';}
   });
   node.querySelectorAll('img').forEach(el=>{const src=el.getAttribute('src');const match=images.find(t=>t.value===src);if(match)el.dataset.v71Image=JSON.stringify(match.p);});
  });
 }
 function target(path){return Array.isArray(path)&&['slides','items'].includes(path[0])?path[0]+':'+path[1]:'section';}
 function selection(id,scroll=false,slide){selected=id;document.querySelectorAll('.v71-selected').forEach(x=>x.classList.remove('v71-selected'));const el=[...document.querySelectorAll('[data-section-id]')].find(e=>e.dataset.sectionId===id);el?.classList.add('v71-selected');
  if(Number.isInteger(slide)){const dot=el?.querySelector(`[data-hero-dot="${slide}"]`);if(dot){const old=editing;editing=false;dot.click();editing=old;}}
  if(scroll&&el)el.scrollIntoView({block:'start',behavior:'instant'});placeHandle();
 }
 function placeHandle(){const handle=document.querySelector('#v71Resize');if(!handle)return;const el=document.querySelector('.v71-selected');if(!el||!editing){handle.hidden=true;return;}const r=el.getBoundingClientRect();handle.hidden=r.bottom<24||r.bottom>innerHeight+20;handle.style.top=(r.bottom-13)+'px';handle.style.left=Math.max(12,r.left+r.width/2-72)+'px';}
 function install(options){api=options;if(installed)return;installed=true;
  global.addEventListener('message',event=>{
   if(!enabled()||event.source!==global.parent||event.origin!==location.origin||event.data?.channel!==channel)return;const m=event.data,s=api.state();
   if(m.action==='render'){
    if(!m.cms||typeof m.cms!=='object')return;
    const next={...s.cms};for(const key of safeKeys)if(m.cms[key]!==undefined)next[key]=m.cms[key];
    // Operational data and session permissions cannot be changed by canvas messages.
    next.users=s.cms.users;next.permissions=s.cms.permissions;s.cms=next;
    if(['tm','ru','en'].includes(m.lang)){s.lang=m.lang;document.documentElement.lang=m.lang;}
    if(m.pageId&&s.cms.pages.some(p=>p.id===m.pageId))api.previewPage(m.pageId);
    selected=m.selected||selected;editing=m.editing!==false;if(Number.isInteger(m.slide))s.heroIndex=m.slide;
    api.render();selection(selected,false,m.slide);send({action:'applied',id:selected});
   }
   if(m.action==='select')selection(m.id,m.scroll===true,m.slide);
  });
  document.addEventListener('click',event=>{
   if(!enabled())return;
   const node=event.target.closest('[data-section-id]');
   if(editing){
    if(event.target.closest('[contenteditable],#v71Resize'))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.target.closest('.site-header,.site-footer')){send({action:'shared',kind:event.target.closest('nav,.footer-links')?'navigation':'settings'});return;}
    if(!node)return;
    const image=event.target.closest('[data-v71-image]'),text=event.target.closest('[data-v71-text]');let p=[];
    try{p=JSON.parse(image?.dataset.v71Image||text?.dataset.v71Text||'[]');}catch{}
    selection(node.dataset.sectionId);send({action:'selected',id:node.dataset.sectionId,target:target(p),path:p,kind:image?'image':'text'});
   }else{const a=event.target.closest('a[href]');if(a&&!a.hasAttribute('download')){event.preventDefault();event.stopImmediatePropagation();}}
  },true);
  document.addEventListener('submit',e=>{if(enabled()){e.preventDefault();e.stopImmediatePropagation();}},true);
  document.addEventListener('dblclick',event=>{
   if(!enabled()||!editing)return;const el=event.target.closest('[data-v71-text]'),section=el?.closest('[data-section-id]');if(!el||!section||el.isContentEditable)return;
   event.preventDefault();event.stopImmediatePropagation();const original=el.innerText;el.setAttribute('contenteditable','plaintext-only');el.classList.add('v71-writing');el.focus();
   const range=document.createRange();range.selectNodeContents(el);const selection=global.getSelection();selection.removeAllRanges();selection.addRange(range);
   let cancelled=false;
   el.addEventListener('keydown',e=>{if(e.key==='Escape'){cancelled=true;el.innerText=original;el.blur();}if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();el.blur();}});
   el.addEventListener('blur',()=>{el.removeAttribute('contenteditable');el.classList.remove('v71-writing');if(!cancelled)send({action:'inline',id:section.dataset.sectionId,path:JSON.parse(el.dataset.v71Text),plain:el.dataset.v71Plain==='1',value:el.innerText});},{once:true});
  },true);
  global.addEventListener('scroll',placeHandle,{passive:true});global.addEventListener('resize',placeHandle);
 }
 function rendered(){if(!enabled())return;document.body.classList.add('v71-canvas');document.body.classList.toggle('v71-editing',editing);
  // Paused while editing, so an input never edits a slide which has moved away.
  api.pauseHero();identify();selection(selected);
  if(!document.getElementById('v71Resize')){const b=document.createElement('button');b.id='v71Resize';b.className='v71-resize';b.textContent='↕ Высота блока';b.title='Потяните вниз, чтобы изменить минимальную высоту';document.body.appendChild(b);
   b.onpointerdown=e=>{const el=document.querySelector('.v71-selected');if(!el)return;e.preventDefault();e.stopPropagation();drag={id:el.dataset.sectionId,y:e.clientY,height:el.getBoundingClientRect().height,value:el.getBoundingClientRect().height};b.setPointerCapture(e.pointerId);};
   b.onpointermove=e=>{if(!drag)return;const el=document.querySelector('.v71-selected');drag.value=Math.max(0,Math.min(1200,drag.height+e.clientY-drag.y));el.style.minHeight=drag.value+'px';placeHandle();};
   b.onpointerup=e=>{if(!drag)return;send({action:'resize',id:drag.id,height:drag.value});drag=null;b.releasePointerCapture(e.pointerId);};
  }
  placeHandle();if(!announced){announced=true;send({action:'ready'});}
 }
 global.KamiranCanvas={install,rendered};
})(window);
