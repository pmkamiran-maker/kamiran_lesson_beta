'use strict';
// Verify message authorization independently of the browser's local test transport.
const vm=require('vm'),fs=require('fs'),path=require('path'),assert=require('assert');
let total=0;
function make(){
 const handlers={};const noop=()=>{};const parent={postMessage:noop};let renders=0;
 const sessionPermissions={fullCms:true,materials:true,tests:true},users=[{id:'retained-user'}];
 const state={query:new URLSearchParams('preview=draft&studio=1&visual=1'),user:{permissions:sessionPermissions},cms:{pages:[{id:'home',path:'/'}],sections:[],permissions:sessionPermissions,users},lang:'ru'};
 const doc={documentElement:{},addEventListener:noop,querySelectorAll:()=>[],querySelector:()=>null,body:{classList:{add:noop,toggle:noop}}};
 const win={parent,document:doc,addEventListener:(key,fn)=>handlers[key]=fn,scrollY:0};
 const context={window:win,document:doc,location:{origin:'http://localhost:3000'},URLSearchParams,innerHeight:900};vm.createContext(context);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../public/js/visual-canvas.js'),'utf8'),context);
 win.KamiranCanvas.install({state:()=>state,localized:v=>v?.ru||v,previewPage:id=>state.pageId=id,render:()=>renders++,pauseHero:noop});
 return {state,parent,handlers,renders:()=>renders,win};
}
function check(n,fn){fn();total++;console.log('PASS '+n);}
const payload={channel:'kamiran-canvas-v71',action:'render',cms:{pages:[{id:'home',path:'/'}],sections:[{id:'new-block'}]},pageId:'home',lang:'tm'};
function fire(c,origin='http://localhost:3000',source=c.parent,data=payload){c.handlers.message({origin,source,data});}
check('Other origins rejected',()=>{const c=make();fire(c,'https://attacker.invalid');assert.equal(c.renders(),0)});
check('Other window rejected',()=>{const c=make();fire(c,undefined,{});assert.equal(c.renders(),0)});
check('Unrelated channel ignored',()=>{const c=make();fire(c,undefined,undefined,{...payload,channel:'unrelated'});assert.equal(c.renders(),0)});
check('Unauthenticated preview ignored',()=>{const c=make();c.state.user=null;fire(c);assert.equal(c.renders(),0)});
check('Ordinary student cannot enable editor',()=>{const c=make();c.state.user.permissions={fullCms:false};fire(c);assert.equal(c.renders(),0)});
check('Public page cannot activate editor',()=>{const c=make();c.state.query=new URLSearchParams('');fire(c);assert.equal(c.renders(),0)});
check('Standalone page cannot activate bridge',()=>{const c=make();c.win.parent=c.win;fire(c);assert.equal(c.renders(),0)});
check('Ordinary draft preview not editable by bridge',()=>{const c=make();c.state.query=new URLSearchParams('preview=draft&studio=1');fire(c);assert.equal(c.renders(),0)});
check('Authorized canvas applies content',()=>{const c=make();fire(c);assert.equal(c.renders(),1);assert.equal(c.state.cms.sections[0].id,'new-block')});
check('Session permissions cannot be overwritten',()=>{const c=make();const original=c.state.cms.permissions;fire(c,undefined,undefined,{...payload,cms:{...payload.cms,permissions:{fullCms:false}}});assert.strictEqual(c.state.cms.permissions,original)});
check('Users cannot be overwritten from canvas',()=>{const c=make();const original=c.state.cms.users;fire(c,undefined,undefined,{...payload,cms:{...payload.cms,users:[{id:'intruder'}]}});assert.strictEqual(c.state.cms.users,original)});
check('Only supported language applied',()=>{const c=make();fire(c,undefined,undefined,{...payload,lang:'unknown'});assert.equal(c.state.lang,'ru')});
console.log('Visual bridge PASS: '+total+' assertions. Actual origin/source checks, isolated VM.');
