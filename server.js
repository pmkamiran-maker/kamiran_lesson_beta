'use strict';

const http = require('http');
const https = require('https');
const querystring = require('querystring');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const child_process = require('child_process');
const { URL } = require('url');
const Access = require('./src/access-control');
const Enterprise = require('./src/enterprise');
const Editor = require('./src/editor');

const ROOT = __dirname;

function loadEnvFile(filePath){
  try {
    if(!fs.existsSync(filePath)) return;
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for(const raw of lines){
      const line = raw.trim();
      if(!line || line.startsWith('#') || !line.includes('=')) continue;
      const eq = line.indexOf('=');
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
      if(key && process.env[key] === undefined) process.env[key] = val;
    }
  } catch(err){
    console.warn('Could not load .env:', err.message);
  }
}
loadEnvFile(path.join(ROOT, '.env'));

const PUBLIC = path.join(ROOT, 'public');
const RUNTIME = path.join(ROOT, 'runtime');
const CMS_FILE = path.join(RUNTIME, 'cms.json');
const CMS_DRAFT_FILE = path.join(RUNTIME, 'cms_draft.json');
const CMS_HISTORY_DIR = path.join(RUNTIME, 'cms_history');
const ONE_C_QUEUE_FILE = path.join(RUNTIME, 'one_c_queue.json');
const DEFAULT_FILE = path.join(ROOT, 'src', 'default-cms.json');
const PORT = Number(process.env.PORT || 3000);
// v66: ADMIN_PASSWORD is no longer an authentication method.
const AUTH_SESSION_MS = 8 * 60 * 60 * 1000;
const oauthStates = new Map();
const authAttempts = new Map();
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || `http://localhost:${PORT}/api/auth/google/callback`;
const PUBLIC_BASE_URL = String(process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const ONE_C_INTEGRATION_ENABLED = String(process.env.ONE_C_INTEGRATION_ENABLED || 'true').toLowerCase() !== 'false';
const ONE_C_API_TOKEN = process.env.ONE_C_API_TOKEN || '';
const ONE_C_PENDING_LIMIT = Number(process.env.ONE_C_PENDING_LIMIT || 20);
const ONE_C_LOCK_TIMEOUT_MINUTES = Number(process.env.ONE_C_LOCK_TIMEOUT_MINUTES || 30);
const ONE_C_MAX_FILE_SIZE_MB = Number(process.env.ONE_C_MAX_FILE_SIZE_MB || 5);
const ONE_C_MAX_FILES_PER_REQUEST = Number(process.env.ONE_C_MAX_FILES_PER_REQUEST || 3);
const SITE_REQUEST_UPLOAD_DIR = path.join(RUNTIME, 'uploads', 'site_requests');
const userSessions = new Map();
const rtcMessages = [];
let rtcSeq = 1;

const mime = {
  '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8',
  '.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.txt':'text/plain; charset=utf-8','.pdf':'application/pdf','.doc':'application/msword','.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','.pptx':'application/vnd.openxmlformats-officedocument.presentationml.presentation','.mp4':'video/mp4','.webm':'video/webm','.ogg':'video/ogg','.zip':'application/zip'
};

const ONE_C_QUEUE_KEYS = ['siteRequests','siteRequestFiles','oneCSyncLogs','siteRequestCounters'];
function defaultOneCQueue(){
  return { siteRequests:[], siteRequestFiles:[], oneCSyncLogs:[], siteRequestCounters:{} };
}
function splitOneCQueue(source){
  const q = defaultOneCQueue();
  if(source && Array.isArray(source.siteRequests)) q.siteRequests = source.siteRequests;
  if(source && Array.isArray(source.siteRequestFiles)) q.siteRequestFiles = source.siteRequestFiles;
  if(source && Array.isArray(source.oneCSyncLogs)) q.oneCSyncLogs = source.oneCSyncLogs;
  if(source && source.siteRequestCounters && typeof source.siteRequestCounters === 'object') q.siteRequestCounters = source.siteRequestCounters;
  return q;
}
function stripOneCQueueFields(source){
  const out = JSON.parse(JSON.stringify(source || {}));
  for(const key of ONE_C_QUEUE_KEYS) delete out[key];
  return out;
}
function atomicWriteJson(filePath, data){
  const tmp = filePath + '.tmp-' + process.pid + '-' + Date.now() + '-' + crypto.randomBytes(4).toString('hex');
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}
function ensureOneCQueueFile(){
  fs.mkdirSync(RUNTIME, { recursive:true });
  if(!fs.existsSync(ONE_C_QUEUE_FILE)){
    let migrated = defaultOneCQueue();
    try {
      if(fs.existsSync(CMS_FILE)){
        const existing = JSON.parse(fs.readFileSync(CMS_FILE, 'utf8'));
        migrated = splitOneCQueue(existing);
      }
    } catch {}
    atomicWriteJson(ONE_C_QUEUE_FILE, migrated);
  }
}
function readOneCQueue(){
  ensureOneCQueueFile();
  try { return { ...defaultOneCQueue(), ...JSON.parse(fs.readFileSync(ONE_C_QUEUE_FILE, 'utf8')) }; }
  catch { return defaultOneCQueue(); }
}
function writeOneCQueue(queue){
  ensureOneCQueueFile();
  atomicWriteJson(ONE_C_QUEUE_FILE, { ...defaultOneCQueue(), ...splitOneCQueue(queue) });
}
function mergeOneCQueue(cms, queue){
  const out = cms || {};
  const q = splitOneCQueue(queue);
  out.siteRequests = q.siteRequests;
  out.siteRequestFiles = q.siteRequestFiles;
  out.oneCSyncLogs = q.oneCSyncLogs;
  out.siteRequestCounters = q.siteRequestCounters;
  return out;
}
function ensureRuntime(){
  fs.mkdirSync(RUNTIME, { recursive:true });
  fs.mkdirSync(CMS_HISTORY_DIR, { recursive:true });
  fs.mkdirSync(path.join(PUBLIC, 'img', 'generated'), { recursive:true });
  fs.mkdirSync(path.join(PUBLIC, 'files', 'generated'), { recursive:true });
  ensureDocumentDirs();
  fs.mkdirSync(path.join(PUBLIC, 'media', 'generated'), { recursive:true });
  fs.mkdirSync(path.join(PUBLIC, 'materials', 'uploads'), { recursive:true });
  fs.mkdirSync(SITE_REQUEST_UPLOAD_DIR, { recursive:true });
  if(!fs.existsSync(CMS_FILE)) fs.copyFileSync(DEFAULT_FILE, CMS_FILE);
  ensureOneCQueueFile();
}
function readCms(){
  ensureRuntime();
  const cms = Editor.migrateFile(CMS_FILE,require('./src/studio').migrateFile(CMS_FILE, Enterprise.migrateFile(CMS_FILE)));
  return mergeOneCQueue(cms, readOneCQueue());
}
function writeCms(cms, options={}){
  ensureRuntime();
  atomicWriteJson(CMS_FILE, stripOneCQueueFields(cms));
  if(options.writeQueue) writeOneCQueue(splitOneCQueue(cms));
}
let cmsWriteLock = Promise.resolve();
async function withCmsWriteLock(fn){
  let release;
  const previous = cmsWriteLock;
  cmsWriteLock = new Promise(resolve => { release = resolve; });
  await previous;
  try {
    const cms = readCms();
    const result = await fn(cms);
    writeCms(cms, {writeQueue:true});
    return result;
  } finally {
    release();
  }
}
function send(res, status, body, type='text/html; charset=utf-8', headers={}){ res.writeHead(status, {'Content-Type':type, ...headers}); res.end(body); }
function json(res, status, data, headers={}){ send(res, status, JSON.stringify(data,null,2), 'application/json; charset=utf-8', headers); }
function esc(s){ return String(s ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c])); }
function parseCookies(req){
  const out={};for(const part of String(req.headers.cookie||'').split(';')){
    const [raw,...values]=part.trim().split('=');if(!raw)continue;
    try{out[decodeURIComponent(raw)]=decodeURIComponent(values.join('='));}catch{}
  }return out;
}
function isAdmin(req){
  return Access.permissions(userFromRequest(req,readCms())).cms;
}
function userFromRequest(req, cms){
  const sid = parseCookies(req).kamiran_user;
  const session = sid && userSessions.get(sid);
  if(!session) return null;
  if(Date.now()-session.createdAt > AUTH_SESSION_MS){userSessions.delete(sid);return null;}
  const user=(cms.users||[]).find(u=>u.id===session.userId);
  if(!Access.active(user)){userSessions.delete(sid);return null;}
  return user;
}
function invalidateUserSessions(userId){
  for(const [sid,value] of userSessions) if(value.userId===userId) userSessions.delete(sid);
}
function apiError(res,status,code,message){ return json(res,status,{ok:false,code,error:message}); }
function authLimit(req,res,scope,email=''){
  const ip=req.socket.remoteAddress||'local'; const key=scope+':'+ip+':'+email;
  const now=Date.now();
  if(authAttempts.size>3000) for(const [k,v] of authAttempts) if(v.until<now)authAttempts.delete(k);
  const old=authAttempts.get(key);const row=old&&old.until>now?old:{count:0,until:now+15*60*1000};
  row.count++;authAttempts.set(key,row);
  const max=scope==='login'?40:scope==='login-ip'?120:scope==='register'?30:20;
  if(row.count>max){apiError(res,429,'TOO_MANY_ATTEMPTS','Too many attempts. Please try again later.');return false;}
  return true;
}
function clearAuthLimit(req,scope,email=''){authAttempts.delete(scope+':'+(req.socket.remoteAddress||'local')+':'+email);}
function auditAccount(cms,actor,action,summary){
  cms.auditLog=Array.isArray(cms.auditLog)?cms.auditLog:[];
  cms.auditLog.unshift({id:crypto.randomUUID(),at:new Date().toISOString(),actor:actor.email,actorId:actor.id,action,summary});
}
function safeAdminCms(cms,user){
  const p=Access.permissions(user);
  if(p.fullCms){const out=stripOneCQueueFields(cms);out.users=(cms.users||[]).map(publicUser);return mergeOneCQueue(out,splitOneCQueue(cms));}
  if(p.content){const out={version:cms.version,schemaVersion:cms.schemaVersion,categories:cms.categories||[]};for(const k of Access.CONTENT_KEYS)out[k]=cms[k]||[];return out;}
  if(p.requests) return {...splitOneCQueue(cms),courses:(cms.courses||[]).map(c=>({id:c.id,code:c.code,title:c.title}))};
  return {};
}
function adminDraftFile(user){return user?.role==='moderator'?path.join(RUNTIME,'cms_draft_moderator.json'):CMS_DRAFT_FILE;}
function readAccountDraft(user){const file=adminDraftFile(user);try{return Editor.migrateFile(file,require('./src/studio').migrateFile(file,JSON.parse(fs.readFileSync(file,'utf8'))));}catch(error){if(error.code==='ENOENT')return null;throw error;}}
function writeAccountDraft(user,cms){ensureRuntime();atomicWriteJson(adminDraftFile(user),stripOneCQueueFields(cms));}
function restrictAdminEndpoint(req,res,url,cms){
  const user=userFromRequest(req,cms),p=Access.permissions(user);
  if(!p.cms){apiError(res,user?403:401,user?'ACCESS_DENIED':'AUTH_REQUIRED','Access denied');return false;}
  if(p.fullCms) return true;
  const common=['/api/admin/export','/api/admin/cms/draft','/api/admin/cms/history'];
  const content=['/api/admin/cms/publish','/api/admin/asset/upload','/api/admin/file/upload','/api/admin/course/save','/api/admin/course/delete'];
  if(common.includes(url.pathname) && (req.method==='GET'||p.content))return true;
  if(p.content&&content.includes(url.pathname))return true;
  if(p.requests&&url.pathname.startsWith('/api/admin/site-requests/'))return true;
  apiError(res,403,'ACCESS_DENIED','This role cannot perform this action');return false;
}
function normalizeUser(input){
  const email = String(input.email || '').trim().toLowerCase();
  const firstName=Access.cleanName(input.firstName),lastName=Access.cleanName(input.lastName);
  const name = [firstName,lastName].filter(Boolean).join(' ') || Access.cleanName(input.name) || email;
  const now = new Date().toISOString();
  const role = input.role || 'user';
  const accountStatus = input.accountStatus || input.learningStatus || 'active';
  const providers = Array.isArray(input.providers) ? [...new Set(input.providers.filter(Boolean))] : (input.provider ? [input.provider] : ['local']);
  return { id: input.id || crypto.randomUUID(), provider: input.provider || providers[0] || 'local', providers, email, name, firstName, lastName, picture: input.picture || '', role, learningStatus:accountStatus, accountStatus, enabled:input.enabled !== false, createdAt: input.createdAt || now, updatedAt: now };
}
function upsertUser(cms, input){
  cms.users = cms.users || [];
  const email = String(input.email || '').trim().toLowerCase();
  const idx = cms.users.findIndex(u => String(u.email || '').toLowerCase() === email && email);
  if(idx >= 0){
    const old = cms.users[idx];
    const providers = [...new Set([...(old.providers || (old.provider?[old.provider]:[])), ...(input.providers || (input.provider?[input.provider]:[]))])];
    cms.users[idx] = {...old, ...input, email, role:old.role || input.role || 'user', providers, passwordHash:old.passwordHash, passwordSalt:old.passwordSalt, createdAt:old.createdAt || input.createdAt || new Date().toISOString(), updatedAt:new Date().toISOString()};
    return cms.users[idx];
  }
  const user = normalizeUser({...input, email});
  cms.users.unshift(user);
  return user;
}

function courseForEnrollment(cms, enrollment){
  return (cms.courses || []).find(c => c.id === enrollment.courseId || c.code === enrollment.courseCode) || {};
}
function resourceCourseIdsForCms(cms, item){
  const ids = [];
  const add = v => { v = String(v || '').trim(); if(v && !ids.includes(v)) ids.push(v); };
  (Array.isArray(item && item.courseIds) ? item.courseIds : []).forEach(add);
  add(item && item.courseId);
  if(item && item.courseCode){
    const c = (cms.courses || []).find(x => x.code === item.courseCode);
    if(c) add(c.id);
  }
  return ids;
}
function resourceMatchesCourseForCms(cms, item, course, enrollment={}){
  if(!item) return false;
  if(item.global === true) return true;
  if(enrollment && enrollment.testId && item.id === enrollment.testId) return true;
  const ids = resourceCourseIdsForCms(cms, item);
  if(course && course.id && ids.includes(course.id)) return true;
  if(course && course.code && item.courseCode === course.code) return true;
  if(course && course.category && item.category === course.category && !ids.length && !item.courseCode) return true;
  return false;
}

function ensureOnlineLearning(cms){
  cms.onlinePrograms = Array.isArray(cms.onlinePrograms) ? cms.onlinePrograms : [];
  cms.onlineProgress = Array.isArray(cms.onlineProgress) ? cms.onlineProgress : [];
  cms.onlineTests = Array.isArray(cms.onlineTests) ? cms.onlineTests : [];
  return cms;
}
function isOnlineTestRecord(test){
  return Boolean(test && (test.onlineOnly || test.checkpoint || String(test.id || '').startsWith('ot_')));
}
function referencedOnlineTestIds(cms){
  const ids = new Set();
  (cms.onlinePrograms || []).forEach(program => (program.modules || []).forEach(module => {
    if(module && module.checkpoint && module.checkpoint.testId) ids.add(String(module.checkpoint.testId));
  }));
  return ids;
}
function readDefaultCms(){
  try { return JSON.parse(fs.readFileSync(DEFAULT_FILE, 'utf8')); }
  catch(err){ return {}; }
}
function defaultOnlineTests(){
  const d = readDefaultCms();
  const out = [];
  const seen = new Set();
  const add = item => {
    if(!item || !item.id || seen.has(item.id)) return;
    if(isOnlineTestRecord(item)) { seen.add(item.id); out.push({...item, onlineOnly:true, checkpoint:true}); }
  };
  (Array.isArray(d.onlineTests) ? d.onlineTests : []).forEach(add);
  (Array.isArray(d.tests) ? d.tests : []).forEach(add);
  return out;
}
function restoreReferencedOnlineTests(cms){
  ensureOnlineLearning(cms);
  const refs = referencedOnlineTestIds(cms);
  if(!refs.size) return 0;
  const existing = new Set((cms.onlineTests || []).filter(Boolean).map(t => String(t.id || '')));
  let added = 0;
  defaultOnlineTests().forEach(t => {
    const id = String(t.id || '');
    if(refs.has(id) && !existing.has(id)){
      cms.onlineTests.push({...t, onlineOnly:true, checkpoint:true});
      existing.add(id);
      added++;
    }
  });
  return added;
}
function findOnlineTest(cms, testId){
  ensureOnlineLearning(cms);
  const id = String(testId || '');
  return (cms.onlineTests || []).find(t => String(t.id || '') === id)
    || (cms.tests || []).find(t => String(t.id || '') === id && isOnlineTestRecord(t))
    || defaultOnlineTests().find(t => String(t.id || '') === id)
    || null;
}
function enrollmentBelongsToUser(enrollment, user){
  if(!enrollment || !user) return false;
  const email = String(user.email || '').toLowerCase();
  return (enrollment.userId && enrollment.userId === user.id) || (enrollment.userEmail && String(enrollment.userEmail).toLowerCase() === email);
}
function onlineProgramMatchesEnrollment(cms, program, enrollment){
  if(!program || !enrollment) return false;
  const course = courseForEnrollment(cms, enrollment);
  const courseId = String(course.id || enrollment.courseId || '');
  const courseCode = String(course.code || enrollment.courseCode || '');
  return String(program.courseId || '') === courseId || (program.courseCode && String(program.courseCode) === courseCode);
}
function flattenOnlineProgram(program){
  const out = [];
  const modules = Array.isArray(program && program.modules) ? program.modules : [];
  modules.forEach((module, moduleIndex) => {
    const moduleId = module.id || `${program.id || 'online'}_m${moduleIndex + 1}`;
    (Array.isArray(module.lessons) ? module.lessons : []).forEach((lesson, lessonIndex) => {
      out.push({ ...lesson, id: lesson.id || `${moduleId}_l${lessonIndex + 1}`, type:'lesson', moduleId, moduleIndex, lessonIndex, moduleTitle: module.title || {} });
    });
    if(module.checkpoint && module.checkpoint.testId){
      const cp = module.checkpoint;
      out.push({ ...cp, id: cp.id || `${moduleId}_test`, type:'test', moduleId, moduleIndex, lessonIndex:9999, moduleTitle: module.title || {} });
    }
  });
  return out;
}
function findOnlineStep(program, stepId){
  return flattenOnlineProgram(program).find(s => String(s.id) === String(stepId));
}
function onlineProgressRecord(cms, user, enrollment, program, create=false){
  ensureOnlineLearning(cms);
  let progress = cms.onlineProgress.find(p => p.userId === user.id && p.enrollmentId === enrollment.id && p.programId === program.id);
  if(!progress && create){
    progress = { id:'opg_'+crypto.randomBytes(6).toString('hex'), userId:user.id, userEmail:user.email || '', enrollmentId:enrollment.id, courseId:enrollment.courseId || program.courseId || '', programId:program.id, completedSteps:[], testResults:{}, createdAt:new Date().toISOString(), updatedAt:new Date().toISOString() };
    cms.onlineProgress.unshift(progress);
  }
  if(progress){
    progress.completedSteps = Array.isArray(progress.completedSteps) ? progress.completedSteps : [];
    progress.testResults = progress.testResults && typeof progress.testResults === 'object' && !Array.isArray(progress.testResults) ? progress.testResults : {};
  }
  return progress;
}
function onlineStepIsPassed(progress, step, passScore=70){
  if(!progress || !step) return false;
  if(step.type === 'lesson') return (progress.completedSteps || []).includes(step.id);
  if(step.type === 'test'){
    const result = progress.testResults && progress.testResults[step.id];
    return Boolean(result && Number(result.score || 0) >= Number(passScore || 70));
  }
  return false;
}
function onlineStepIsUnlocked(program, progress, stepId){
  const steps = flattenOnlineProgram(program);
  const passScore = Number(program.passScore || 70);
  for(const step of steps){
    if(String(step.id) === String(stepId)) return true;
    if(!onlineStepIsPassed(progress, step, passScore)) return false;
  }
  return false;
}
function onlineAccessContext(cms, req, payload){
  ensureOnlineLearning(cms);
  const user = userFromRequest(req, cms);
  if(!user) return {statusCode:401, body:{ok:false, error:'Войдите в аккаунт, чтобы открыть онлайн-обучение.'}};
  const enrollment = (cms.enrollments || []).find(e => e.id === payload.enrollmentId && enrollmentBelongsToUser(e, user));
  if(!enrollment) return {statusCode:404, body:{ok:false, error:'Назначение курса не найдено.'}};
  const program = (cms.onlinePrograms || []).find(p => p.id === payload.programId && p.enabled !== false);
  if(!program || !onlineProgramMatchesEnrollment(cms, program, enrollment)) return {statusCode:404, body:{ok:false, error:'Онлайн-программа для этого курса не найдена.'}};
  const step = findOnlineStep(program, payload.stepId);
  if(!step) return {statusCode:404, body:{ok:false, error:'Урок или тест не найден.'}};
  const progress = onlineProgressRecord(cms, user, enrollment, program, true);
  if(!onlineStepIsUnlocked(program, progress, step.id)) return {statusCode:403, body:{ok:false, error:'Сначала завершите предыдущие уроки и проверку знаний.'}};
  return {user, enrollment, program, step, progress};
}

function userOnlineEnrollments(cms, user){
  if(!user) return [];
  return (cms.enrollments || []).filter(e => enrollmentBelongsToUser(e, user) && (cms.onlinePrograms || []).some(p => p.enabled !== false && onlineProgramMatchesEnrollment(cms, p, e)));
}
function rtcAccessAllowed(cms, req){
  if(isAdmin(req)) return true;
  const user = userFromRequest(req, cms);
  if(!user) return false;
  const role = user.role === 'student' ? 'learner' : user.role === 'trainer' ? 'teacher' : user.role;
  if(['onlineLearner','teacher','admin'].includes(role)) return true;
  return userOnlineEnrollments(cms, user).length > 0;
}

function isOwnedByUser(row, user){
  if(!row || !user) return false;
  const email = String(user.email || '').toLowerCase();
  return (row.userId && row.userId === user.id) || (row.submitted_by_user_id && row.submitted_by_user_id === user.id) || (row.userEmail && String(row.userEmail).toLowerCase() === email) || (row.user_email && String(row.user_email).toLowerCase() === email);
}
function sanitizeCmsForPublic(cms, req){
  const out = JSON.parse(JSON.stringify(cms));
  const user = userFromRequest(req, cms);
  const studioPreview = new URL(req.url, 'http://local').searchParams.get('preview')==='draft' && Access.permissions(user).fullCms;
  out.users = [];
  out.requests = [];
  out.siteRequests = [];
  out.siteRequestFiles = [];
  out.oneCSyncLogs = [];
  out.siteRequestCounters = {};
  out.auditLog = [];
  out.enrollments = user ? (cms.enrollments || []).filter(e => isOwnedByUser(e, user)) : [];
  out.testResults = Access.permissions(user).tests ? (cms.testResults || []).filter(r => isOwnedByUser(r, user)) : [];
  out.permissions=Access.permissions(user);
  delete out.onlinePrograms; delete out.onlineProgress; delete out.onlineTests; delete out.videos; delete out.managedBlocks; delete out.homeSections;
  if(Array.isArray(out.tests)) out.tests = (Access.permissions(user).tests?out.tests:[]).filter(t => t.enabled !== false).map(t => ({...t, questions:(t.questions || []).map(q => { const copy={...q}; delete copy.correct; return copy; })}));
  if(Array.isArray(out.materials)) out.materials = out.materials.filter(m => m.enabled !== false);
  if(Array.isArray(out.news)) out.news = out.news.filter(n => n.enabled !== false);
  if(Array.isArray(out.courses)) out.courses = out.courses.filter(c => c.enabled !== false);
  if(Array.isArray(out.sections)) out.sections = out.sections.filter(section => section.enabled !== false || studioPreview);
  if(Array.isArray(out.navigation)) out.navigation = out.navigation.filter(item => item.enabled !== false);
  if(out.documentModule){
    const dm = out.documentModule;
    const allowedForms = (dm.forms || []).filter(f => f.is_active && f.visibility !== 'admin');
    const allowedFormIds = new Set(allowedForms.map(f => f.id));
    const ownSubs = user ? (dm.submissions || []).filter(s => s.submitted_by_user_id === user.id || String(s.user_email || '').toLowerCase() === String(user.email || '').toLowerCase()) : [];
    const ownSubIds = new Set(ownSubs.map(s => s.id));
    out.documentModule = {
      forms: allowedForms,
      formQuestions: (dm.formQuestions || []).filter(q => allowedFormIds.has(q.form_id) && q.input_type !== 'admin_only' && q.input_type !== 'hidden'),
      submissions: ownSubs,
      generatedDocuments: (dm.generatedDocuments || []).filter(g => ownSubIds.has(g.submission_id)).map(g => ({id:g.id, template_id:g.template_id, submission_id:g.submission_id, docx_path:g.docx_path, pdf_path:g.pdf_path, zip_path:g.zip_path, created_at:g.created_at, generation_log_json:g.generation_log_json}))
    };
  }
  // Release/debug records can contain historical private content; not a public API.
  delete out.release; delete out.migration; delete out.authBootstrap;
  if(!Access.permissions(user).tests){
    const testLink=value=>{try{return /^\/tests?(?:\/|$)/i.test(decodeURIComponent(new URL(String(value||''),'http://local').pathname));}catch{return false;}};
    function prune(value){
      if(Array.isArray(value))return value.map(prune).filter(x=>x!==null);
      if(value&&typeof value==='object'){
        if(value.page==='tests'||value.type==='tests'||['href','url','link'].some(k=>testLink(value[k])))return null;
        const obj={};for(const [k,v] of Object.entries(value)){
          if(k==='tests'||k==='testResults'){obj[k]=[];continue;}
          if(/^test(?:Id|Ids|Count|Link|Url)$/i.test(k)||testLink(k))continue;
          const clean=prune(v);if(clean!==null)obj[k]=clean;
        }return obj;
      }return value;
    }
    return Enterprise.filterPublic(prune(out),cms,user,{preview:req.url.includes('preview=draft')});
  }
  return Enterprise.filterPublic(out,cms,user,{preview:req.url.includes('preview=draft')});
}
function isSecureRequest(req){
  return Boolean((req.socket && req.socket.encrypted) || String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https');
}
function cookieString(req, name, value, opts={}){
  const attrs = [`${name}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if(isSecureRequest(req)) attrs.push('Secure');
  if(opts.maxAge !== undefined) attrs.push(`Max-Age=${opts.maxAge}`);
  return attrs.join('; ');
}
function createUserSession(req, user){
  const sid = crypto.randomBytes(24).toString('hex');
  const previous=parseCookies(req).kamiran_user;if(previous)userSessions.delete(previous);
  userSessions.set(sid, {userId:user.id, createdAt:Date.now()});
  return cookieString(req, 'kamiran_user', sid,{maxAge:AUTH_SESSION_MS/1000});
}
function publicUser(user){
  if(!user)return null;
  return {id:user.id,firstName:user.firstName||'',lastName:user.lastName||'',name:user.name||'',email:user.email,
    role:user.role||'user',picture:user.picture||'',provider:user.provider||'local',providers:user.providers||[],
    enabled:user.enabled!==false,accountStatus:user.accountStatus||'active',createdAt:user.createdAt||'',
    passwordRecoveryRequestedAt:user.passwordRecoveryRequestedAt||'',emailVerified:user.emailVerified===true,hasPassword:Boolean(user.passwordHash),mustChangePassword:user.mustChangePassword===true,
    profileIncomplete:!user.firstName||!user.lastName,programmeAccess:Enterprise.clone(user.programmeAccess||[]),permissions:{...Access.permissions(user),materials:Enterprise.canMaterials(user)}};
}
function normalizeEmail(value){ return String(value || '').trim().toLowerCase(); }
function isValidEmail(value){ return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value)); }
function passwordPolicy(password){
  const p = String(password || '');
  if(p.length < 8) return 'Password must contain at least 8 characters';
  if(p.length > 200) return 'Password is too long';
  return '';
}
function hashPassword(password, salt=''){
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), actualSalt, 64).toString('hex');
  return {salt:actualSalt, hash};
}
function verifyPassword(password, user){
  if(typeof password!=='string'||!password||!user||!user.passwordHash||!user.passwordSalt)return false;
  const candidate = Buffer.from(hashPassword(password, user.passwordSalt).hash, 'hex');
  const expected = Buffer.from(String(user.passwordHash), 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}
function sha256(value){ return crypto.createHash('sha256').update(String(value)).digest('hex'); }
function readDraftCms(){return readAccountDraft(null);}
function writeDraftCms(cms){ ensureRuntime(); atomicWriteJson(CMS_DRAFT_FILE, stripOneCQueueFields(cms)); }
function snapshotCms(cms, label='publish'){
  ensureRuntime();
  const stamp = new Date().toISOString().replace(/[:.]/g,'-');
  const file = path.join(CMS_HISTORY_DIR, `${stamp}__${String(label).replace(/[^a-z0-9_-]+/gi,'_')}.json`);
  atomicWriteJson(file, stripOneCQueueFields(cms)); return file;
}
function mergeAdminCmsPayload(current,incoming,user){
  if(!incoming||typeof incoming!=='object'||Array.isArray(incoming))throw makePublicError('Invalid CMS payload',400);
  let next;
  if(user?.role==='moderator'){
    next=JSON.parse(JSON.stringify(current));
    for(const key of Access.CONTENT_KEYS)if(Array.isArray(incoming[key]))next[key]=incoming[key];
  }else next=JSON.parse(JSON.stringify({...current,...incoming}));
  for(const key of ['users','enrollments','testResults','requests','auditLog','authBootstrap','businessRequests','certificates','enterpriseMigration','studioMigration','editorMigration','contentRevision']){
    if(Object.prototype.hasOwnProperty.call(current,key))next[key]=current[key];else delete next[key];
  }
  if(!next.documentModule&&current.documentModule)next.documentModule=current.documentModule;
  // Submitted documents are operational state, not content drafts.
  if(current.documentModule && next.documentModule)for(const k of ['submissions','generatedDocuments','packageGenerations']){
    if(current.documentModule[k])next.documentModule[k]=current.documentModule[k];
  }
  next.version=current.version;next.schemaVersion=current.schemaVersion;next.retiredRoutes=['/online','/videos','/teaching'];
  for(const key of ['onlinePrograms','onlineProgress','onlineTests','videos'])delete next[key];
  Enterprise.validateCms(next); require('./src/studio').validate(next);Editor.validate(next);
  return mergeOneCQueue(next,splitOneCQueue(current));
}
function httpsRequest(method, urlString, body='', headers={}){
  return new Promise((resolve, reject) => {
    const u = new URL(urlString);
    const req = https.request({method, hostname:u.hostname, path:u.pathname + u.search, headers}, res => {
      let data='';
      res.on('data', d => data += d);
      res.on('end', () => resolve({status:res.statusCode, headers:res.headers, body:data}));
    });
    req.setTimeout(15000,()=>req.destroy(new Error('Upstream timeout')));
    req.on('error', reject);
    if(body) req.write(body);
    req.end();
  });
}
function serveFile(res, filePath){
  const ext = path.extname(filePath).toLowerCase();
  const type = mime[ext] || 'application/octet-stream';
  const privateAsset=filePath.includes(path.join('runtime','certificate_scans')) || res.getHeader('X-Kamiran-Private');
  const cache = privateAsset ? 'private, no-store, max-age=0' : ['.css','.js'].includes(ext) ? 'no-store, max-age=0' : ['.svg','.jpg','.jpeg','.png','.webp','.pdf','.doc','.docx','.xlsx','.pptx','.mp4','.webm','.ogg','.zip'].includes(ext) ? 'public, max-age=3600' : 'no-cache';
  res.writeHead(200, {'Content-Type': type, 'Cache-Control': cache});
  fs.createReadStream(filePath).pipe(res);
}
function staticPath(urlPath){
  const clean = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
  const file = path.join(PUBLIC, clean);
  if(!file.startsWith(PUBLIC)) return null;
  return fs.existsSync(file) && fs.statSync(file).isFile() ? file : null;
}
function readBody(req, limit=25_000_000){
  return new Promise((resolve, reject) => {
    let body = '';
    let tooLarge = false;
    req.on('data', chunk => {
      if(tooLarge) return;
      body += chunk;
      if(body.length > limit){
        tooLarge = true;
        body = '';
      }
    });
    req.on('end', () => {
      if(tooLarge) {
        const err = new Error('Request body too large');
        err.statusCode = 413;
        err.publicMessage = 'Слишком большой запрос. Уменьшите размер вложений.';
        return reject(err);
      }
      const type = req.headers['content-type'] || '';
      if(type.includes('application/json')) { try { resolve(JSON.parse(body || '{}')); } catch { resolve({}); } }
      else { resolve(Object.fromEntries(new URLSearchParams(body).entries())); }
    });
    req.on('error', reject);
  });
}
function saveDataUrl(dataUrl){
  if(!dataUrl || !String(dataUrl).startsWith('data:')) return '';
  const raw = String(dataUrl);
  const comma = raw.indexOf(',');
  if(comma < 0) return '';
  const header = raw.slice(0, comma);
  const b64 = raw.slice(comma + 1);
  const mimeMatch = header.match(/^data:([^;]+);base64$/i);
  if(!mimeMatch) return '';
  const type = mimeMatch[1].toLowerCase();
  const map = {
    'image/png': ['img/generated','png'],
    'image/jpeg': ['img/generated','jpg'],
    'image/jpg': ['img/generated','jpg'],
    'image/webp': ['img/generated','webp'],
    'image/svg+xml': ['img/generated','svg'],
    'application/pdf': ['files/generated','pdf'],
    'application/msword': ['files/generated','doc'],
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['files/generated','docx'],
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['files/generated','xlsx'],
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['files/generated','pptx'],
    'text/plain': ['files/generated','txt'],
    'application/zip': ['files/generated','zip'],
    'application/x-zip-compressed': ['files/generated','zip'],
    'video/mp4': ['media/generated','mp4'],
    'video/webm': ['media/generated','webm'],
    'video/ogg': ['media/generated','ogg']
  };
  const meta = map[type];
  if(!meta) throw new Error('Unsupported upload type: ' + type);
  const bytes = Buffer.from(b64, 'base64');
  if(bytes.length > 70_000_000) throw new Error('Uploaded file is too large');
  const [dir, ext] = meta;
  const name = `asset-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const fullDir = path.join(PUBLIC, dir);
  fs.mkdirSync(fullDir, { recursive:true });
  fs.writeFileSync(path.join(fullDir, name), bytes);
  return `/${dir}/${name}`;
}
function redirect(res,location,headers={}){res.writeHead(302,{'Location':location,'Cache-Control':'no-store',...headers});res.end();}
function resolveGoogleAccount(cms,profile,linkUserId=null){
  const identity=Access.validateGoogleProfile(profile);cms.users=cms.users||[];
  let user=cms.users.find(u=>u.googleSub===identity.googleSub);
  if(user){
    if(linkUserId&&linkUserId!==user.id)throw Object.assign(new Error('This Google account belongs to another profile'),{code:'GOOGLE_LINK_CONFLICT'});
    if(!Access.active(user))throw Object.assign(new Error('Disabled account'),{code:'ACCOUNT_DISABLED'});
    // Preserve the name edited by the owner; fill missing names from Google claims.
    user.firstName=user.firstName||identity.firstName;user.lastName=user.lastName||identity.lastName;
    user.name=[user.firstName,user.lastName].filter(Boolean).join(' ')||identity.name||user.name;
    user.picture=identity.picture||user.picture;user.updatedAt=new Date().toISOString();return user;
  }
  const existing=cms.users.find(u=>normalizeEmail(u.email)===identity.email);
  const linking=linkUserId&&cms.users.find(u=>u.id===linkUserId);
  if(existing||linking){
    if(!linking||existing?.id!==linking.id||!Access.active(linking)||linking.mustChangePassword)throw Object.assign(new Error('Sign in locally before linking Google'),{code:'GOOGLE_LINK_REQUIRED'});
    if(linking.googleSub&&linking.googleSub!==identity.googleSub)throw Object.assign(new Error('A different Google account is already linked'),{code:'GOOGLE_LINK_CONFLICT'});
    Object.assign(linking,{googleSub:identity.googleSub,emailVerified:true,picture:identity.picture||linking.picture});
    linking.firstName=linking.firstName||identity.firstName;linking.lastName=linking.lastName||identity.lastName;
    linking.name=[linking.firstName,linking.lastName].filter(Boolean).join(' ')||identity.name;
    linking.providers=[...new Set([...(linking.providers||['local']),'google'])];
    auditAccount(cms,linking,'google_link','Google linked after authenticated account confirmation');return linking;
  }
  user=normalizeUser({...identity,provider:'google',providers:['google'],role:'user'});
  Object.assign(user,{googleSub:identity.googleSub,emailVerified:true});cms.users.unshift(user);
  auditAccount(cms,user,'google_register','Google account registered');return user;
}
function initializeAccounts(){
  ensureRuntime();
  if(process.env.KAMIRAN_SKIP_BOOTSTRAP==='true')return;
  const cms=readCms();if(cms.authBootstrap?.version>=66)return;
  const seedFile=path.join(ROOT,'src','owner-bootstrap.json');if(!fs.existsSync(seedFile))return;
  const seed=JSON.parse(fs.readFileSync(seedFile,'utf8'));
  if(!isValidEmail(seed.email)||!seed.passwordHash||!seed.passwordSalt)throw new Error('Invalid owner bootstrap configuration');
  if((cms.users||[]).some(u=>normalizeEmail(u.email)===normalizeEmail(seed.email))){
    console.warn('Owner bootstrap skipped: that email already exists. No existing account has been promoted.');return;
  }
  const backupDir=path.join(RUNTIME,'backups');fs.mkdirSync(backupDir,{recursive:true});
  fs.copyFileSync(CMS_FILE,path.join(backupDir,'cms-before-v66-'+Date.now()+'.json'));
  const user=normalizeUser({firstName:seed.firstName,lastName:seed.lastName,email:seed.email,role:'superadmin',provider:'local',providers:['local']});
  Object.assign(user,{passwordHash:seed.passwordHash,passwordSalt:seed.passwordSalt,emailVerified:false,mustChangePassword:true,bootstrapLocalOnly:true});
  cms.users=cms.users||[];cms.users.unshift(user);cms.authBootstrap={version:66,userId:user.id,createdAt:new Date().toISOString()};
  auditAccount(cms,user,'owner_created','One-time local owner created; initial password change required');writeCms(cms);
  console.log('v66: local owner account created. Sign in through /login; change the initial password before production.');
}
function deniedPage(req,res,status=403){
  const lang=parseCookies(req).kamiran_lang||'tm';
  const msg={tm:['Elýeterlilik çäklendirilen','Bu bölüm diňe administrator tarapyndan ygtyýar berlen işgärler üçin açyk.','Baş sahypa'],ru:['Доступ ограничен','Этот раздел доступен только сотрудникам с правами, выданными администратором.','На главную'],en:['Access restricted','This section is available only to staff authorised by the administrator.','Home']}[lang]||['Access restricted','Please contact the administrator.','Home'];
  return send(res,status,`<!doctype html><html lang="${esc(lang)}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${msg[0]} | KÄMIRAN</title><body style="font:18px system-ui;background:#F7FCFC;color:#003F46;padding:8vw"><main style="max-width:640px;margin:auto"><h1>${msg[0]}</h1><p>${msg[1]}</p><a href="/">${msg[2]}</a></main></body></html>`,'text/html; charset=utf-8',{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex'});
}

function pageHtml(kind){
  const title = kind === 'admin' ? 'KÄMIRAN CMS' : 'KÄMIRAN — Industrial Safety Training Center';
  const js = kind === 'admin' ? '/js/admin.js' : '/js/app.js';
  return `<!doctype html><html lang="tm"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#006D77"><title>${title}</title><meta name="description" content="KÄMIRAN industrial safety, occupational safety and HSE training center"><link rel="icon" href="/img/ui/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/img/ui/kamiran-logo-header.png"><link rel="stylesheet" href="/css/kamiran-premium.css?v=71.0.0"><link rel="stylesheet" href="/css/kamiran-responsive.css?v=71.0.0"><link rel="stylesheet" href="/css/kamiran-accounts.css?v=71.0.0"><link rel="stylesheet" href="/css/kamiran-enterprise.css?v=71.0.0"><link rel="stylesheet" href="/css/kamiran-studio.css?v=71.0.0"><link rel="stylesheet" href="/css/kamiran-editor.css?v=71.0.0"><link rel="stylesheet" href="/css/kamiran-visual-builder.css?v=71.0.0"></head><body class="${kind === 'admin' ? 'admin-page' : 'site-page'}"><div id="app"><div class="boot-screen"><img src="/img/ui/kamiran-logo-full.png" alt="KÄMIRAN"><span>Loading…</span></div></div><script src="/js/editor-schema.js?v=71.0.0" defer></script><script src="/js/cms-layout.js?v=71.0.0" defer></script><script src="${kind === 'admin' ? '/js/visual-builder.js' : '/js/visual-canvas.js'}?v=71.0.0" defer></script><script src="${js}?v=71.0.0" defer></script></body></html>`;
}
function requireAdmin(req, res){
  if(!isAdmin(req)){ json(res, 401, {ok:false, error:'Unauthorized'}); return false; }
  return true;
}
/* ================= DOCUMENT TEMPLATE BUILDER / KÄMIRAN ================= */
const DOCUMENT_DIR = path.join(RUNTIME, 'documents');
const DOC_TEMPLATE_DIR = path.join(DOCUMENT_DIR, 'templates');
const DOC_GENERATED_DIR = path.join(DOCUMENT_DIR, 'generated');
const DOC_PACKAGE_DIR = path.join(DOCUMENT_DIR, 'packages');

function ensureDocumentDirs(){
  fs.mkdirSync(DOC_TEMPLATE_DIR, { recursive:true });
  fs.mkdirSync(DOC_GENERATED_DIR, { recursive:true });
  fs.mkdirSync(DOC_PACKAGE_DIR, { recursive:true });
}
function safeName(name){
  return String(name || 'file').replace(/[^\w.\-а-яА-ЯёЁäÄöÖüÜşŞçÇňŇýÝ\s]/g, '_').replace(/\s+/g, '_').slice(0, 160);
}
function dataUrlToBuffer(dataUrl){
  const raw = String(dataUrl || '');
  const comma = raw.indexOf(',');
  if(comma < 0) throw new Error('File data is empty');
  const header = raw.slice(0, comma);
  const b64 = raw.slice(comma + 1);
  const mimeMatch = header.match(/^data:([^;]+);base64$/i);
  if(!mimeMatch) throw new Error('Unsupported file data');
  return { mime:mimeMatch[1].toLowerCase(), buffer:Buffer.from(b64, 'base64') };
}
function documentDownloadUrl(absPath){
  const rel = path.relative(DOCUMENT_DIR, absPath).replace(/\\/g, '/');
  return '/documents/' + encodeURIComponent(rel).replace(/%2F/g, '/');
}
function serveDocumentFile(res, urlPath){
  const rel = decodeURIComponent(urlPath.replace(/^\/documents\//, ''));
  const fp = path.normalize(path.join(DOCUMENT_DIR, rel));
  if(!fp.startsWith(DOCUMENT_DIR) || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) return false;
  return serveFile(res, fp), true;
}

const crcTable = (() => {
  const table = [];
  for(let n=0;n<256;n++){
    let c=n;
    for(let k=0;k<8;k++) c = ((c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1));
    table[n]=c>>>0;
  }
  return table;
})();
function crc32(buf){
  let crc = 0 ^ (-1);
  for(let i=0;i<buf.length;i++) crc = (crc >>> 8) ^ crcTable[(crc ^ buf[i]) & 0xff];
  return (crc ^ (-1)) >>> 0;
}
function parseZip(buffer){
  const sig = 0x06054b50;
  let eocd = -1;
  for(let i=buffer.length-22; i>=Math.max(0, buffer.length-70000); i--){
    if(buffer.readUInt32LE(i) === sig){ eocd = i; break; }
  }
  if(eocd < 0) throw new Error('DOCX ZIP structure not found');
  const total = buffer.readUInt16LE(eocd + 10);
  const cdOffset = buffer.readUInt32LE(eocd + 16);
  const entries = [];
  let p = cdOffset;
  for(let n=0; n<total; n++){
    if(buffer.readUInt32LE(p) !== 0x02014b50) throw new Error('Invalid central directory');
    const method = buffer.readUInt16LE(p + 10);
    const crc = buffer.readUInt32LE(p + 16);
    const compSize = buffer.readUInt32LE(p + 20);
    const uncompSize = buffer.readUInt32LE(p + 24);
    const nameLen = buffer.readUInt16LE(p + 28);
    const extraLen = buffer.readUInt16LE(p + 30);
    const commentLen = buffer.readUInt16LE(p + 32);
    const localOffset = buffer.readUInt32LE(p + 42);
    const name = buffer.slice(p + 46, p + 46 + nameLen).toString('utf8');
    const lp = localOffset;
    if(buffer.readUInt32LE(lp) !== 0x04034b50) throw new Error('Invalid local header');
    const lnameLen = buffer.readUInt16LE(lp + 26);
    const lextraLen = buffer.readUInt16LE(lp + 28);
    const dataStart = lp + 30 + lnameLen + lextraLen;
    const compressed = buffer.slice(dataStart, dataStart + compSize);
    let data;
    if(method === 0) data = compressed;
    else if(method === 8) data = zlib.inflateRawSync(compressed);
    else data = compressed;
    entries.push({name, method, crc, compressed, data, uncompSize});
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}
function buildZip(entries){
  const locals = [];
  const centrals = [];
  let offset = 0;
  for(const e of entries){
    const nameBuf = Buffer.from(e.name, 'utf8');
    const raw = Buffer.isBuffer(e.data) ? e.data : Buffer.from(String(e.data || ''), 'utf8');
    const method = e.method === 0 ? 0 : 8;
    const comp = method === 0 ? raw : zlib.deflateRawSync(raw);
    const crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10); local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBuf, comp);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8); central.writeUInt16LE(method, 10);
    central.writeUInt16LE(0, 12); central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(comp.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30); central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34); central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + comp.length;
  }
  const centralStart = offset;
  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4); eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(centralStart, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...locals, centralBuf, eocd]);
}
function extractDocxFields(filePath){
  const buf = fs.readFileSync(filePath);
  const entries = parseZip(buf);
  const fields = new Set();
  const oldFields = new Set();
  for(const e of entries){
    if(!/\.xml$/i.test(e.name)) continue;
    const xml = e.data.toString('utf8');
    let m;
    const rx = /\{\{\s*([#\/]?[a-zA-Z0-9_.-]+)\s*\}\}/g;
    while((m = rx.exec(xml))){
      const key = m[1].replace(/^#|^\//, '');
      if(key && !['/listeners','#listeners'].includes(key)) fields.add(key);
    }
    const oldRx = /_Контрагент[\p{L}\d\s._-]*/gu;
    while((m = oldRx.exec(xml))) oldFields.add(m[0].trim().slice(0, 120));
    const orgRx = /_Организация[\p{L}\d\s._-]*/gu;
    while((m = orgRx.exec(xml))) oldFields.add(m[0].trim().slice(0, 120));
  }
  return { fields:[...fields].sort(), oldFields:[...oldFields].sort() };
}
function xmlEscapeValue(v){
  return String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function plainText(v){ return String(v ?? '').replace(/<[^>]*>/g,'').trim(); }
function ensureDocumentModule(cms){
  cms.documentModule = cms.documentModule || {};
  const dm = cms.documentModule;
  dm.templates = dm.templates || [];
  dm.templateFields = dm.templateFields || [];
  dm.forms = dm.forms || [];
  dm.formQuestions = dm.formQuestions || [];
  dm.submissions = dm.submissions || [];
  dm.generatedDocuments = dm.generatedDocuments || [];
  dm.packages = dm.packages || [];
  dm.packageGenerations = dm.packageGenerations || [];
  dm.organizationSettings = dm.organizationSettings || defaultOrganizationSettings();
  if(!dm.forms.some(f => f.slug === 'customer-data')) addDefaultDocumentForms(dm);
  ensureUnifiedDocumentForms(dm);
  return dm;
}

function localizeTextValue(value, fromLang, toLang){
  const raw = String(value ?? '').trim();
  if(!raw) return '';
  if(fromLang === toLang) return raw;
  if(fromLang === 'ru' && (toLang === 'tm' || toLang === 'en')) return transliterateRuToLatin(raw);
  if((fromLang === 'tm' || fromLang === 'en') && toLang === 'ru') return transliterateLatinToRu(raw);
  return raw;
}
function transliterateRuToLatin(input){
  const map = {
    'А':'A','Б':'B','В':'W','Г':'G','Д':'D','Е':'E','Ё':'Ýo','Ж':'Ž','З':'Z','И':'I','Й':'Ý','К':'K','Л':'L','М':'M','Н':'N','О':'O','П':'P','Р':'R','С':'S','Т':'T','У':'U','Ф':'F','Х':'H','Ц':'S','Ч':'Ç','Ш':'Ş','Щ':'Ş','Ъ':'','Ы':'Y','Ь':'','Э':'E','Ю':'Ýu','Я':'Ýa',
    'а':'a','б':'b','в':'w','г':'g','д':'d','е':'e','ё':'ýo','ж':'ž','з':'z','и':'i','й':'ý','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'h','ц':'s','ч':'ç','ш':'ş','щ':'ş','ъ':'','ы':'y','ь':'','э':'e','ю':'ýu','я':'ýa'
  };
  return String(input).split('').map(ch => map[ch] !== undefined ? map[ch] : ch).join('');
}
function transliterateLatinToRu(input){
  let out = String(input);
  const reps = [
    [/Myradowiç/gi,'Мырадович'],[/Muradowiç/gi,'Мурадович'],[/Myrad/gi,'Мырад'],[/Murad/gi,'Мурад'],
    [/Ýa/g,'Я'],[/ÝU/g,'Ю'],[/Ýu/g,'Ю'],[/ýa/g,'я'],[/ýu/g,'ю'],[/Ç/g,'Ч'],[/ç/g,'ч'],[/Ş/g,'Ш'],[/ş/g,'ш'],[/Ž/g,'Ж'],[/ž/g,'ж'],[/Ý/g,'Й'],[/ý/g,'й']
  ];
  reps.forEach(([rx, val]) => out = out.replace(rx, val));
  const map = {A:'А',B:'Б',W:'В',V:'В',G:'Г',D:'Д',E:'Е',Z:'З',I:'И',Y:'Ы',K:'К',L:'Л',M:'М',N:'Н',O:'О',P:'П',R:'Р',S:'С',T:'Т',U:'У',F:'Ф',H:'Х',a:'а',b:'б',w:'в',v:'в',g:'г',d:'д',e:'е',z:'з',i:'и',y:'ы',k:'к',l:'л',m:'м',n:'н',o:'о',p:'п',r:'р',s:'с',t:'т',u:'у',f:'ф',h:'х'};
  return out.split('').map(ch => map[ch] !== undefined ? map[ch] : ch).join('');
}
function normalizeLanguageCode(lang){
  lang = String(lang || '').toLowerCase();
  if(['ru','tm','en'].includes(lang)) return lang;
  return 'ru';
}
function parseListenersValue(value){
  if(Array.isArray(value)) return value;
  if(!value) return [];
  if(typeof value === 'string'){
    const trimmed = value.trim();
    if(!trimmed) return [];
    try { const parsed = JSON.parse(trimmed); return Array.isArray(parsed) ? parsed : []; } catch {}
    return trimmed.split(/\n+/).map((line, idx) => line.trim()).filter(Boolean).map((line, idx) => {
      const parts = line.split('|').map(x => x.trim());
      return {listener_index:idx+1, listener_fullname:parts[0]||line, listener_position:parts[1]||'', listener_program:parts[2]||'', listener_application_number:parts[3]||'', listener_phone:parts[4]||'', listener_email:parts[5]||''};
    });
  }
  return [];
}
function expandBaseField(obj, base, lang){
  const suffixes = ['ru','tm','en'];
  const baseVal = obj[base];
  const suffixed = suffixes.find(l => obj[`${base}_${l}`]);
  const sourceLang = baseVal ? lang : (suffixed || lang);
  const sourceValue = baseVal || obj[`${base}_${suffixed}`];
  if(!sourceValue) return;
  suffixes.forEach(target => {
    const key = `${base}_${target}`;
    if(!obj[key]) obj[key] = localizeTextValue(sourceValue, sourceLang, target);
  });
}
function normalizeDocumentAnswers(form, rawAnswers){
  const answers = {...(rawAnswers || {})};
  const sourceLang = normalizeLanguageCode(answers.source_language || answers.form_language || answers.input_language || (form && form.default_language) || 'ru');
  answers.source_language = sourceLang;
  const bases = [
    'customer_name','customer_director_fullname','customer_director_short','customer_address','customer_bank','customer_authority_basis','customer_contact_person',
    'teacher_fullname','teacher_short','teacher_address','teacher_passport_issued_by','teacher_bank',
    'listener_fullname','listener_position','listener_program'
  ];
  bases.forEach(base => expandBaseField(answers, base, sourceLang));
  if(answers.listeners !== undefined){
    answers.listeners = parseListenersValue(answers.listeners).map((row, idx) => {
      const r = {...row};
      r.listener_index = r.listener_index || idx + 1;
      ['listener_fullname','listener_position','listener_program'].forEach(base => expandBaseField(r, base, sourceLang));
      return r;
    });
  }
  answers.__auto_language_fill = true;
  answers.__document_language_targets = ['ru_tm','ru_en'];
  return answers;
}
function ensureUnifiedDocumentForms(dm){
  const now = new Date().toISOString();
  const setForm = (slug, patch) => {
    const f = dm.forms.find(x => x.slug === slug);
    if(f) Object.assign(f, patch, {updated_at:now});
    return f;
  };
  setForm('customer-data', {visibility:'customer', roles:['guest','learner','student'], legacyPublicHidden:true});
  setForm('teacher-data', {visibility:'teacher', roles:['teacher','trainer'], legacyPublicHidden:true});
  setForm('listeners', {visibility:'teacher', roles:['teacher','trainer'], legacyPublicHidden:true, is_active:true});
  const addForm = (form, questions) => {
    if(dm.forms.some(f => f.slug === form.slug)) return;
    dm.forms.push({...form, created_at:now, updated_at:now});
    questions.forEach((q, i) => dm.formQuestions.push({id:'q_'+form.slug+'_'+q.key, form_id:form.id, order_no:i+1, placeholder_ru:'', placeholder_tm:'', help_text_ru:'', help_text_tm:'', options_json:'[]', validation_rules_json:'{}', created_at:now, updated_at:now, ...q}));
  };
  addForm({id:'form_unified_customer', title:'Единая анкета заказчика / слушателя', slug:'unified-customer-data', description:'Заполните данные один раз. Система подготовит поля для документов RU/TM и EN/RU.', visibility:'customer', roles:['guest','learner','student'], is_active:true, is_unified:true, document_language_pairs:['ru_tm','ru_en']}, [
    {key:'source_language',label_ru:'На каком языке вы заполняете анкету?',label_tm:'Anketany haýsy dilde doldurýarsyňyz?',label_en:'Which language are you filling in?',input_type:'select',required:true,options_json:'["ru","tm","en"]'},
    {key:'customer_name',label_ru:'Полное наименование организации / Ф.И.О.',label_tm:'Guramanyň doly ady / FAA',label_en:'Company full name / Full name',input_type:'text',required:true},
    {key:'customer_director_fullname',label_ru:'Ф.И.О. директора полностью',label_tm:'Direktoryň FAA',label_en:'Director full name',input_type:'text',required:false},
    {key:'customer_director_short',label_ru:'Фамилия и инициалы директора',label_tm:'Direktoryň familiýasy we baş harplary',label_en:'Director surname and initials',input_type:'text',required:false},
    {key:'customer_address',label_ru:'Юридический адрес / адрес',label_tm:'Hukuk salgysy / salgysy',label_en:'Legal address / address',input_type:'textarea',required:true},
    {key:'customer_bank',label_ru:'Банк',label_tm:'Bank',label_en:'Bank',input_type:'text',required:false},
    {key:'customer_account',label_ru:'Расчётный счёт',label_tm:'Hasaplaşyk hasaby',label_en:'Account number',input_type:'text',required:false},
    {key:'customer_mfo',label_ru:'МФО / BAB',label_tm:'BAB / MFO',label_en:'MFO / BAB',input_type:'text',required:false},
    {key:'customer_tax_code',label_ru:'Налоговый код / ИНН',label_tm:'Salgyt kody / ŞSB',label_en:'Tax code',input_type:'text',required:false},
    {key:'customer_authority_basis',label_ru:'Основание полномочий',label_tm:'Ygtyýarlygyň esasy',label_en:'Authority basis',input_type:'select',required:false,options_json:'["Устав","Доверенность","Charter","Power of attorney"]'},
    {key:'customer_contact_person',label_ru:'Контактное лицо',label_tm:'Habarlaşmak üçin jogapkär adam',label_en:'Contact person',input_type:'text',required:false},
    {key:'customer_phone',label_ru:'Телефон',label_tm:'Telefon',label_en:'Phone',input_type:'text',required:false},
    {key:'customer_email',label_ru:'Email',label_tm:'Email',label_en:'Email',input_type:'text',required:false}
  ]);
  addForm({id:'form_unified_teacher_listeners', title:'Единая анкета учителя и слушателей', slug:'unified-teacher-listeners', description:'Учитель заполняет свои данные и список учеников. Данные готовятся для RU/TM и EN/RU документов.', visibility:'teacher', roles:['teacher','trainer'], is_active:true, is_unified:true, document_language_pairs:['ru_tm','ru_en']}, [
    {key:'source_language',label_ru:'На каком языке вы заполняете анкету?',label_tm:'Anketany haýsy dilde doldurýarsyňyz?',label_en:'Which language are you filling in?',input_type:'select',required:true,options_json:'["ru","tm","en"]'},
    {key:'teacher_fullname',label_ru:'Ф.И.О. учителя полностью',label_tm:'Mugallymyň FAA',label_en:'Teacher full name',input_type:'text',required:true},
    {key:'teacher_short',label_ru:'Фамилия и инициалы учителя',label_tm:'Familiýasy we baş harplary',label_en:'Teacher surname and initials',input_type:'text',required:false},
    {key:'teacher_address',label_ru:'Адрес проживания',label_tm:'Ýaşaýan salgysy',label_en:'Residential address',input_type:'textarea',required:true},
    {key:'teacher_passport',label_ru:'Паспорт серия/номер',label_tm:'Pasport seriýa/belgi',label_en:'Passport series/number',input_type:'text',required:true},
    {key:'teacher_passport_issued_by',label_ru:'Кем выдан паспорт',label_tm:'Pasporty beren edara',label_en:'Passport issued by',input_type:'textarea',required:true},
    {key:'teacher_tax_code',label_ru:'Налоговый код',label_tm:'Salgyt kody',label_en:'Tax code',input_type:'text',required:false},
    {key:'teacher_bank',label_ru:'Банк',label_tm:'Bank',label_en:'Bank',input_type:'text',required:false},
    {key:'teacher_account',label_ru:'Расчётный счёт',label_tm:'Hasaplaşyk hasaby',label_en:'Account number',input_type:'text',required:false},
    {key:'teacher_corr_account',label_ru:'Корреспондентский счёт',label_tm:'Korrespondent hasap',label_en:'Correspondent account',input_type:'text',required:false},
    {key:'teacher_mfo',label_ru:'МФО / BAB',label_tm:'MFO / BAB',label_en:'MFO / BAB',input_type:'text',required:false},
    {key:'listeners',label_ru:'Список слушателей',label_tm:'Diňleýjileriň sanawy',label_en:'Learner list',input_type:'table',required:false,help_text_ru:'Каждая строка: Ф.И.О. | должность | программа | номер заявки | телефон | email'}
  ]);
  if(!dm.packages.some(p => p.slug === 'package-ru-tm')) dm.packages.push({id:'pkg_ru_tm', slug:'package-ru-tm', title:'Пакет документов RU/TM', description:'Два языка документа: русский и туркменский. Использует поля *_ru и *_tm.', template_ids_json:'[]', language_pair:['ru','tm'], is_active:true, created_at:now, updated_at:now});
  if(!dm.packages.some(p => p.slug === 'package-en-ru')) dm.packages.push({id:'pkg_en_ru', slug:'package-en-ru', title:'Пакет документов EN/RU', description:'Два языка документа: английский и русский. Использует поля *_en и *_ru.', template_ids_json:'[]', language_pair:['en','ru'], is_active:true, created_at:now, updated_at:now});
}

function defaultOrganizationSettings(){
  return {
    executor_name_ru:'Индивидуальное предприятие «KÄMIRAN»',
    executor_name_tm:'“KÄMIRAN” hususy kärhanasy',
    executor_director_fullname_ru:'',
    executor_director_fullname_tm:'',
    executor_director_short_ru:'',
    executor_director_short_tm:'',
    executor_address_ru:'744000, Туркменистан, г. Ашхабад, пр. Великого С. Туркменбаши, 81',
    executor_address_tm:'744000, Türkmenistan, Aşgabat ş., Beýik S. Türkmenbaşy şaýoly, 81',
    executor_tax_code:'',
    executor_bank_ru:'',
    executor_bank_tm:'',
    executor_account:'',
    executor_mfo:'',
    license_number:'',
    license_date_ru:'',
    license_date_tm:''
  };
}
function pushForm(dm, form, questions){
  dm.forms.push(form);
  questions.forEach((q, i) => dm.formQuestions.push({ id:'q_'+form.slug+'_'+q.key, form_id:form.id, order_no:i+1, ...q }));
}
function addDefaultDocumentForms(dm){
  const now = new Date().toISOString();
  const f1 = {id:'form_customer_data', title:'Данные Контрагента / Заказчика', slug:'customer-data', description:'Данные заказчика для договоров и приложений', visibility:'customer', is_active:true, created_at:now, updated_at:now};
  pushForm(dm, f1, [
    ['customer_name_ru','Полное наименование организации на русском','Guramanyň doly ady rus dilinde','text',true],
    ['customer_name_tm','Полное наименование организации на туркменском','Guramanyň doly ady türkmen dilinde','text',true],
    ['customer_director_fullname_ru','Ф.И.О. директора полностью на русском','Direktoryň FAAa rus dilinde','text',true],
    ['customer_director_fullname_tm','Ф.И.О. директора полностью на туркменском','Direktoryň FAAa türkmen dilinde','text',true],
    ['customer_director_short_ru','Фамилия и инициалы директора на русском','Direktoryň familiýasy we baş harplary rus dilinde','text',true],
    ['customer_director_short_tm','Фамилия и инициалы директора на туркменском','Direktoryň familiýasy we baş harplary türkmen dilinde','text',true],
    ['customer_address_ru','Юридический адрес на русском','Hukuk salgysy rus dilinde','textarea',true],
    ['customer_address_tm','Юридический адрес на туркменском','Hukuk salgysy türkmen dilinde','textarea',true],
    ['customer_bank_ru','Банк на русском','Bankyň ady rus dilinde','text',true],
    ['customer_bank_tm','Банк на туркменском','Bankyň ady türkmen dilinde','text',true],
    ['customer_account','Расчётный счёт','Hasaplaşyk hasaby','text',true],
    ['customer_mfo','МФО / BAB','BAB / MFO','text',true],
    ['customer_tax_code','Налоговый код / ИНН','Salgyt kody / ŞSB','text',false],
    ['customer_authority_basis','Основание полномочий','Ygtyýarlygyň esasy','select',true],
    ['customer_contact_person','Контактное лицо','Habarlaşmak üçin jogapkär adam','text',false],
    ['customer_phone','Телефон','Telefon','text',false],
    ['customer_email','Email','Email','text',false]
  ].map(x=>({key:x[0],label_ru:x[1],label_tm:x[2],input_type:x[3],required:x[4],placeholder_ru:'',placeholder_tm:'',help_text_ru:'',help_text_tm:'',options_json:x[0]==='customer_authority_basis'?'["Устав","Доверенность"]':'[]',validation_rules_json:'{}',created_at:now,updated_at:now})));
  const f2 = {id:'form_teacher_data', title:'Данные Учителя', slug:'teacher-data', description:'Данные преподавателя / физического лица', visibility:'teacher', is_active:true, created_at:now, updated_at:now};
  pushForm(dm, f2, [
    ['teacher_fullname_ru','Ф.И.О. учителя на русском','Mugallymyň FAAa rus dilinde','text',true],
    ['teacher_fullname_tm','Ф.И.О. учителя на туркменском','Mugallymyň FAAa türkmen dilinde','text',true],
    ['teacher_short_ru','Фамилия и инициалы учителя на русском','Familiýasy we baş harplary rus dilinde','text',true],
    ['teacher_short_tm','Фамилия и инициалы учителя на туркменском','Familiýasy we baş harplary türkmen dilinde','text',true],
    ['teacher_address_ru','Адрес проживания на русском','Ýaşaýan salgysy rus dilinde','textarea',true],
    ['teacher_address_tm','Адрес проживания на туркменском','Ýaşaýan salgysy türkmen dilinde','textarea',true],
    ['teacher_passport','Паспорт серия/номер','Pasport seriýa/belgi','text',true],
    ['teacher_passport_issued_by_ru','Кем выдан паспорт на русском','Pasporty beren edara rus dilinde','textarea',true],
    ['teacher_passport_issued_by_tm','Кем выдан паспорт на туркменском','Pasporty beren edara türkmen dilinde','textarea',true],
    ['teacher_tax_code','Налоговый код','Salgyt kody','text',true],
    ['teacher_bank_ru','Банк на русском','Bank rus dilinde','text',false],
    ['teacher_bank_tm','Банк на туркменском','Bank türkmen dilinde','text',false],
    ['teacher_account','Расчётный счёт','Hasaplaşyk hasaby','text',false],
    ['teacher_corr_account','Корреспондентский счёт','Korrespondent hasap','text',false],
    ['teacher_mfo','МФО / BAB','MFO / BAB','text',false]
  ].map(x=>({key:x[0],label_ru:x[1],label_tm:x[2],input_type:x[3],required:x[4],placeholder_ru:'',placeholder_tm:'',help_text_ru:'',help_text_tm:'',options_json:'[]',validation_rules_json:'{}',created_at:now,updated_at:now})));
  const f3 = {id:'form_admin_document', title:'Внутренние данные документа', slug:'admin-document-data', description:'Поля, доступные только администратору', visibility:'admin', is_active:true, created_at:now, updated_at:now};
  pushForm(dm, f3, [
    ['contract_number','Регистрационный номер договора','Şertnamanyň hasaba alyş belgisi','text',true],
    ['contract_date','Дата регистрации','Hasaba alyş senesi','date',true],
    ['start_date','Дата начала действия','Başlanýan sene','date',false],
    ['end_date','Дата окончания действия','Tamamlanýan sene','date',false],
    ['act_temp_number','Временный номер акта','Akt wagtlaýyn belgisi','text',false],
    ['total_sum','Сумма','Jemi','number',false],
    ['total_sum_words_ru','Сумма прописью RU','Jemi ýazmaça RU','text',false],
    ['total_sum_words_tm','Сумма прописью TM','Jemi ýazmaça TM','text',false]
  ].map(x=>({key:x[0],label_ru:x[1],label_tm:x[2],input_type:x[3],required:x[4],source_type:'admin_only',placeholder_ru:'',placeholder_tm:'',help_text_ru:'',help_text_tm:'',options_json:'[]',validation_rules_json:'{}',created_at:now,updated_at:now})));
  const f4 = {id:'form_listeners', title:'Список слушателей', slug:'listeners', description:'Таблица слушателей', visibility:'admin', is_active:true, created_at:now, updated_at:now};
  pushForm(dm, f4, [
    {key:'listeners',label_ru:'Таблица слушателей',label_tm:'Diňleýjileriň sanawy',input_type:'table',required:true,placeholder_ru:'',placeholder_tm:'',help_text_ru:'listener_fullname_ru, listener_position_ru, listener_program_ru...',help_text_tm:'',options_json:'[]',validation_rules_json:'{}',created_at:now,updated_at:now}
  ]);
}
function templateSourceDefault(key){
  if(/^executor_|^license_/.test(key)) return 'organization_settings';
  if(/^course_/.test(key)) return 'course_data';
  if(key === 'listeners' || /^listener_/.test(key)) return 'listeners';
  if(/^teacher_/.test(key)) return 'teacher_answer';
  if(/^(contract_|start_date|end_date|act_|total_)/.test(key)) return 'admin_only';
  if(/^customer_/.test(key)) return 'customer_answer';
  return 'manual';
}
function defaultTemplateType(){ return 'Договор на обучение'; }
function upsertTemplateFields(dm, templateId, fieldKeys){
  const now = new Date().toISOString();
  const existing = dm.templateFields.filter(f => f.template_id === templateId);
  const seen = new Set();
  for(const key of fieldKeys){
    seen.add(key);
    let f = existing.find(x => x.field_key === key);
    if(!f){
      dm.templateFields.push({ id:'tf_'+crypto.randomBytes(5).toString('hex'), template_id:templateId, field_key:key, field_type:key==='listeners'?'table':'text', source_type:templateSourceDefault(key), source_key:key, required:true, default_value:'', validation_rules_json:'{}', created_at:now, updated_at:now });
    } else {
      f.updated_at = now;
    }
  }
  dm.templateFields = dm.templateFields.filter(f => f.template_id !== templateId || seen.has(f.field_key));
}
function collectQuestionsByKey(dm){
  const map = {};
  (dm.formQuestions || []).forEach(q => { map[q.key] = q; });
  return map;
}
function validateNamePair(ru, tm){
  const warnings = [];
  const r = String(ru || '');
  const t = String(tm || '');
  if(/Мурад/i.test(r) && /Myrad/i.test(t)) warnings.push('RU/TM Ф.И.О.: Мурад должен соответствовать Murad, а не Myrad.');
  if(/Мырад/i.test(r) && /Murad/i.test(t)) warnings.push('RU/TM Ф.И.О.: Мырад должен соответствовать Myrad, а не Murad.');
  if(/Мурадович/i.test(r) && /Myradowiç/i.test(t)) warnings.push('RU/TM отчество: Мурадович должно соответствовать Muradowiç, а не Myradowiç.');
  if(/Мырадович/i.test(r) && /Muradowiç/i.test(t)) warnings.push('RU/TM отчество: Мырадович должно соответствовать Myradowiç, а не Muradowiç.');
  return warnings;
}
function validateSubmissionData(dm, template, data, submission){
  const errors = [];
  const warnings = [];
  const fields = dm.templateFields.filter(f => f.template_id === template.id);
  for(const f of fields){
    if(f.required && f.source_type !== 'manual' && f.source_type !== 'listeners' && f.field_key !== 'listeners'){
      const val = data[f.field_key];
      if(val === undefined || val === null || String(val).trim() === '') errors.push(`Обязательное поле пустое: ${f.field_key}`);
    }
  }
  if(fields.some(f => f.field_key === 'listeners') && (!Array.isArray(data.listeners) || data.listeners.length < 1)) errors.push('Для шаблона требуется таблица listeners, но слушатели не добавлены.');
  warnings.push(...validateNamePair(data.customer_director_fullname_ru, data.customer_director_fullname_tm));
  warnings.push(...validateNamePair(data.teacher_fullname_ru, data.teacher_fullname_tm));
  return {errors, warnings};
}
function buildDataFromSources(cms, template, submission, overrideData={}){
  const dm = ensureDocumentModule(cms);
  const form = submission && dm.forms.find(f => f.id === submission.form_id);
  const answers = normalizeDocumentAnswers(form, submission && submission.answers_json || {});
  const adminAnswers = normalizeDocumentAnswers(null, submission && submission.admin_answers_json || {});
  const data = {...answers, ...adminAnswers, ...overrideData};
  Object.assign(data, dm.organizationSettings || {});
  const course = (cms.courses || []).find(c => c.id === data.course_id || c.code === data.course_code) || {};
  if(course.id){
    data.course_code = course.code || data.course_code || '';
    data.course_name_ru = course.title && course.title.ru || '';
    data.course_name_tm = course.title && course.title.tm || '';
    data.course_hours = course.durationHours || '';
    data.course_price = course.price && (course.price.ru || course.price.en || course.price.tm) || '';
    data.course_quantity = data.course_quantity || 1;
    data.course_total = data.course_total || data.course_price || '';
  }
  if(!Array.isArray(data.listeners)){
    if(typeof data.listeners === 'string'){
      try { data.listeners = JSON.parse(data.listeners); } catch { data.listeners = []; }
    } else data.listeners = [];
  }
  return data;
}
function replaceLoops(xml, data, log){
  return xml.replace(/\{\{#listeners\}\}([\s\S]*?)\{\{\/listeners\}\}/g, (match, inner) => {
    const rows = Array.isArray(data.listeners) ? data.listeners : [];
    if(!rows.length){ log.warnings.push('listeners block is empty'); return ''; }
    return rows.map((row, idx) => inner.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (m, k) => {
      const val = row[k] !== undefined ? row[k] : (k === 'listener_index' ? idx + 1 : '');
      log.replaced_fields.push(k);
      return xmlEscapeValue(val);
    })).join('');
  });
}
function generateDocxFromTemplate(cms, templateId, submissionId, overrideData={}){
  ensureDocumentDirs();
  const dm = ensureDocumentModule(cms);
  const template = dm.templates.find(t => t.id === templateId);
  if(!template) throw new Error('Template not found');
  const submission = dm.submissions.find(s => s.id === submissionId) || {answers_json:{}, admin_answers_json:{}, id:submissionId || 'test'};
  const data = buildDataFromSources(cms, template, submission, overrideData);
  const validation = validateSubmissionData(dm, template, data, submission);
  if(validation.errors.length && !overrideData.__allowInvalid) throw new Error(validation.errors.join('\n'));
  const log = { template_id:template.id, submission_id:submission.id, generated_at:new Date().toISOString(), replaced_fields:[], missing_fields:[], unknown_fields:[], warnings:[...validation.warnings], source_summary:{customer_answers:Object.keys(submission.answers_json||{}).length,admin_answers:Object.keys(submission.admin_answers_json||{}).length,organization_settings:Object.keys(dm.organizationSettings||{}).length,course_data:0}};
  const entries = parseZip(fs.readFileSync(template.file_path));
  const knownFields = new Set(dm.templateFields.filter(f => f.template_id === template.id).map(f => f.field_key));
  const newEntries = entries.map(e => {
    if(!/\.xml$/i.test(e.name)) return e;
    let xml = e.data.toString('utf8');
    xml = replaceLoops(xml, data, log);
    xml = xml.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (m, key) => {
      if(!knownFields.has(key)) log.unknown_fields.push(key);
      const val = data[key];
      if(val === undefined || val === null || String(val) === ''){ log.missing_fields.push(key); return ''; }
      log.replaced_fields.push(key);
      return xmlEscapeValue(val);
    });
    return {...e, data:Buffer.from(xml,'utf8'), method:8};
  });
  log.replaced_fields = [...new Set(log.replaced_fields)].sort();
  log.missing_fields = [...new Set(log.missing_fields)].sort();
  log.unknown_fields = [...new Set(log.unknown_fields)].sort();
  if((template.old_fields || []).length) log.warnings.push('В исходном DOCX найдены старые поля: ' + template.old_fields.slice(0, 5).join(', '));
  const name = `${safeName(template.slug || template.title)}-${Date.now()}.docx`;
  const docxPath = path.join(DOC_GENERATED_DIR, name);
  fs.writeFileSync(docxPath, buildZip(newEntries.map(x=>({name:x.name,data:x.data,method:x.method}))));
  const pdfPath = createPdfForDocx(docxPath, path.join(DOC_GENERATED_DIR, name.replace(/\.docx$/i,'.pdf')), template.title, data, log);
  const zipPath = path.join(DOC_GENERATED_DIR, name.replace(/\.docx$/i,'.zip'));
  fs.writeFileSync(zipPath, buildZip([{name:path.basename(docxPath), data:fs.readFileSync(docxPath), method:8},{name:path.basename(pdfPath), data:fs.readFileSync(pdfPath), method:8},{name:'generation_log.json', data:Buffer.from(JSON.stringify(log,null,2),'utf8'), method:8}]));
  const record = { id:'gd_'+crypto.randomBytes(6).toString('hex'), template_id:template.id, submission_id:submission.id, docx_path:documentDownloadUrl(docxPath), pdf_path:documentDownloadUrl(pdfPath), zip_path:documentDownloadUrl(zipPath), generation_log_json:log, generated_by:'admin', created_at:new Date().toISOString() };
  dm.generatedDocuments.unshift(record);
  return record;
}

function createPdfForDocx(docxPath, pdfPath, title, data, log){
  try {
    const outDir = path.dirname(pdfPath);
    const res = child_process.spawnSync('soffice', ['--headless','--convert-to','pdf','--outdir',outDir,docxPath], {encoding:'utf8', timeout:45000});
    const converted = path.join(outDir, path.basename(docxPath).replace(/\.docx$/i,'.pdf'));
    if(res.status === 0 && fs.existsSync(converted)){
      if(converted !== pdfPath) fs.renameSync(converted, pdfPath);
      return pdfPath;
    }
  } catch(err) {
    log.warnings.push('LibreOffice PDF conversion unavailable, fallback PDF summary was created.');
  }
  return createSimplePdfFile(pdfPath, title, data, log);
}

function pdfEscape(s){ return String(s||'').replace(/[\\()]/g, '\\$&').replace(/\r?\n/g, ' '); }
function createSimplePdfFile(filePath, title, data, log){
  const lines = [
    `KAMIRAN generated document`,
    `Template: ${title}`,
    `Generated: ${log.generated_at}`,
    `Replaced fields: ${log.replaced_fields.join(', ') || '-'}`,
    `Missing fields: ${log.missing_fields.join(', ') || '-'}`,
    `Warnings: ${log.warnings.join('; ') || '-'}`
  ];
  Object.keys(data).filter(k => typeof data[k] !== 'object').slice(0, 35).forEach(k => lines.push(`${k}: ${data[k]}`));
  let y = 780;
  const content = ['BT /F1 11 Tf 50 '+y+' Td'];
  lines.forEach((line, i) => { if(i) content.push('0 -18 Td'); content.push(`(${pdfEscape(line).slice(0, 130)}) Tj`); });
  content.push('ET');
  const stream = content.join('\n');
  const objs = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    `5 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj`
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for(const obj of objs){ offsets.push(Buffer.byteLength(pdf)); pdf += obj + '\n'; }
  const xrefPos = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objs.length+1}\n0000000000 65535 f \n`;
  for(let i=1;i<offsets.length;i++) pdf += String(offsets[i]).padStart(10,'0') + ' 00000 n \n';
  pdf += `trailer << /Size ${objs.length+1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  fs.writeFileSync(filePath, Buffer.from(pdf,'binary'));
  return filePath;
}
function testData(){
  return {
    customer_name_ru:'Общество с ограниченной ответственностью «Алтын Йол Сервис»',
    customer_name_tm:'«Altyn Ýol Hyzmat» Hojalyk Jemgyýeti',
    customer_director_fullname_ru:'Байрамов Арслан Мурадович',
    customer_director_fullname_tm:'Baýramow Arslan Muradowiç',
    customer_director_short_ru:'Байрамов А.М.',
    customer_director_short_tm:'Baýramow A.M.',
    customer_address_ru:'г. Ашхабад, ул. Битарап Туркменистан, д. 25',
    customer_address_tm:'Aşgabat ş., Bitarap Türkmenistan köç., 25 jaý',
    customer_bank_ru:'Государственный коммерческий банк Туркменистан',
    customer_bank_tm:'Türkmenistanyň Döwlet täjirçilik banky',
    customer_account:'20510100000000000000',
    customer_mfo:'390101',
    teacher_fullname_ru:'Назаров Сердар Мурадович',
    teacher_fullname_tm:'Nazarow Serdar Muradowiç',
    teacher_short_ru:'Назаров С.М.',
    teacher_short_tm:'Nazarow S.M.',
    teacher_address_ru:'г. Ашхабад, ул. 10 йыл Абаданчылык, д. 15',
    teacher_address_tm:'Aşgabat ş., 10 ýyl Abadançylyk köç., 15 jaý',
    teacher_passport:'I-AŞ №123456',
    teacher_passport_issued_by_ru:'Ашхабадским городским управлением полиции',
    teacher_passport_issued_by_tm:'Aşgabat şäher polisiýa müdirligi tarapyndan',
    teacher_tax_code:'123456789012',
    teacher_bank_ru:'Государственный коммерческий банк Туркменистан',
    teacher_bank_tm:'Türkmenistanyň Döwlet täjirçilik banky',
    teacher_account:'20510100000000000001',
    teacher_corr_account:'30101800000000000001',
    teacher_mfo:'390101',
    contract_number:'TEST-001',
    contract_date:new Date().toISOString().slice(0,10),
    listeners:[{listener_index:1,listener_fullname_ru:'Атаев Мердан',listener_fullname_tm:'Ataýew Merdan',listener_position_ru:'Инженер',listener_position_tm:'Inžener',listener_program_ru:'Промышленная безопасность',listener_program_tm:'Senagat howpsuzlygy',listener_application_number:'A-001'}],
    __allowInvalid:true
  };
}

function normalizedCourse(payload, existing={}){
  const now = new Date().toISOString();
  const id = payload.id || existing.id || (payload.code ? String(payload.code).replace(/\W+/g,'').toLowerCase() : `c${Date.now()}`);
  const imgFromUpload = saveDataUrl(payload.imageDataUrl || '');
  function obj(field, fallback=''){
    if(typeof field === 'object' && field) return field;
    return { ru: field || fallback, tm: field || fallback, en: field || fallback };
  }
  function lines(v){ return Array.isArray(v) ? v : String(v || '').split('\n').map(x=>x.trim()).filter(Boolean); }
  return {
    ...existing,
    id,
    code: payload.code || existing.code || id.toUpperCase(),
    category: payload.category || existing.category || 'general',
    title: obj(payload.title, existing.title && existing.title.ru || ''),
    summary: obj(payload.summary, existing.summary && existing.summary.ru || ''),
    image: imgFromUpload || payload.image || existing.image || '/img/photos/industrial-safety.webp',
    durationHours: String(payload.durationHours || existing.durationHours || '40'),
    durationDays: String(payload.durationDays || existing.durationDays || '5'),
    format: obj(payload.format, existing.format && existing.format.ru || 'Очное / корпоративное / выездное обучение'),
    languages: Array.isArray(payload.languages) ? payload.languages : String(payload.languages || 'ru,tm,en').split(',').map(x=>x.trim()).filter(Boolean),
    price: obj(payload.price, existing.price && existing.price.ru || 'По запросу'),
    certificate: payload.certificate === undefined ? (existing.certificate ?? true) : Boolean(payload.certificate),
    support: payload.support === undefined ? (existing.support ?? true) : Boolean(payload.support),
    rating: Number(payload.rating || existing.rating || 4.8),
    learners: Number(payload.learners || existing.learners || 0),
    author: obj(payload.author, existing.author && existing.author.ru || 'KÄMIRAN'),
    audience: obj(payload.audience, existing.audience && existing.audience.ru || ''),
    modules: { ru: lines(payload.modulesRu || (existing.modules && existing.modules.ru || [])), tm: lines(payload.modulesTm || (existing.modules && existing.modules.tm || [])), en: lines(payload.modulesEn || (existing.modules && existing.modules.en || [])) },
    outcomes: { ru: lines(payload.outcomesRu || (existing.outcomes && existing.outcomes.ru || [])), tm: lines(payload.outcomesTm || (existing.outcomes && existing.outcomes.tm || [])), en: lines(payload.outcomesEn || (existing.outcomes && existing.outcomes.en || [])) },
    badges: lines(payload.badges || existing.badges || []),
    status: payload.status || existing.status || 'published',
    createdAt: existing.createdAt || now,
    updatedAt: now
  };
}

/* ================= 1C DOCUMENT FLOW QUEUE ================= */
const SITE_REQUEST_STATUSES = new Set(['new','pending_1c','locked_for_1c','registered_in_1c','error_retry','error_manual','manual_processed']);
const SITE_REQUEST_FILE_EXTS = new Set(['.pdf','.doc','.docx','.xls','.xlsx','.jpg','.jpeg','.png']);
const SITE_REQUEST_MIME = new Set([
  'application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/jpeg','image/jpg','image/png','application/octet-stream'
]);
function ensureOneCModule(cms){
  cms.siteRequests = Array.isArray(cms.siteRequests) ? cms.siteRequests : [];
  cms.siteRequestFiles = Array.isArray(cms.siteRequestFiles) ? cms.siteRequestFiles : [];
  cms.oneCSyncLogs = Array.isArray(cms.oneCSyncLogs) ? cms.oneCSyncLogs : [];
  cms.siteRequestCounters = cms.siteRequestCounters && typeof cms.siteRequestCounters === 'object' ? cms.siteRequestCounters : {};
  return cms;
}
function nowIso(){ return new Date().toISOString(); }
function oneCNowReached(value){
  if(!value) return true;
  const d = new Date(value);
  return isNaN(d) || d.getTime() <= Date.now();
}
function addMinutes(date, minutes){
  const d = new Date(date || Date.now());
  d.setMinutes(d.getMinutes() + Number(minutes || 0));
  return d.toISOString();
}
function generatedExternalId(cms){
  ensureOneCModule(cms);
  const year = new Date().getFullYear();
  const key = String(year);
  const existingMax = (cms.siteRequests || []).reduce((max, r) => {
    const m = String(r.external_id || '').match(new RegExp('^SITE-' + year + '-(\\d{6})$'));
    return m ? Math.max(max, Number(m[1])) : max;
  }, 0);
  const current = Math.max(Number(cms.siteRequestCounters[key] || 0), existingMax) + 1;
  cms.siteRequestCounters[key] = current;
  return `SITE-${year}-${String(current).padStart(6,'0')}`;
}
function stablePayload(value){
  if(value === null || value === undefined) return value;
  if(Array.isArray(value)) return value.map(stablePayload);
  if(typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(k => [k, stablePayload(value[k])]));
  return value;
}
function stripBinaryPayload(value){
  if(value === null || value === undefined) return value;
  if(Array.isArray(value)) return value.map(stripBinaryPayload).filter(v => v !== undefined);
  if(typeof value === 'object') {
    const out = {};
    for(const [k,v] of Object.entries(value)){
      if(['dataUrl','fileDataUrl','content','base64','buffer'].includes(k)) continue;
      const cleaned = stripBinaryPayload(v);
      if(cleaned !== undefined) out[k] = cleaned;
    }
    return out;
  }
  if(typeof value === 'string' && value.startsWith('data:') && value.includes(';base64,')) return undefined;
  return value;
}
function stripFilesFromPayload(value){
  const cleaned = stripBinaryPayload(value);
  if(cleaned && typeof cleaned === 'object' && !Array.isArray(cleaned)) delete cleaned.files;
  return cleaned;
}
function makePublicError(message, statusCode=400){
  const err = new Error(message);
  err.statusCode = statusCode;
  err.publicMessage = message;
  return err;
}
function requestDedupeKey(data){
  if(data.idempotency_key) return String(data.idempotency_key).slice(0, 200);
  const payload = {
    form_type:data.form_type || data.formType || 'general',
    client_name:data.client_name || data.name || data.clientName || '',
    contact_person:data.contact_person || data.contactPerson || data.name || '',
    phone:data.phone || '', email:String(data.email || '').toLowerCase(), company:data.company || '',
    subject:data.subject || data.course || data.service || '', message:data.message || '',
    payload:stablePayload(data.payload_json || data.payload || data.answers || data)
  };
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}
function publicSiteRequestRecord(r){
  return { external_id:r.external_id, status:r.status, one_c_document_number:r.one_c_document_number || '', created_at:r.created_at };
}
function normalizeSiteRequestPayload(payload, opts={}){
  const p = payload || {};
  const formType = opts.form_type || p.form_type || p.formType || (p.course ? 'course_request' : 'site_contact');
  const clientName = p.client_name || p.clientName || p.name || p.customer_name_ru || p.company || '';
  const contactPerson = p.contact_person || p.contactPerson || p.contact || p.name || p.customer_contact_person || '';
  const subject = p.subject || p.course || p.service || p.title || (formType === 'document_form' ? 'Document form submission' : 'Site request');
  return {
    form_type:String(formType).slice(0, 120),
    client_name:String(clientName).slice(0, 300),
    contact_person:String(contactPerson).slice(0, 300),
    phone:String(p.phone || p.customer_phone || '').slice(0, 120),
    email:String(p.email || p.customer_email || '').trim().toLowerCase().slice(0, 180),
    company:String(p.company || p.customer_name_ru || '').slice(0, 300),
    subject:String(subject).slice(0, 300),
    message:String(p.message || p.comment || p.note || '').slice(0, 5000),
    payload_json:stripFilesFromPayload(stablePayload(opts.payload_json || p.payload_json || p.payload || p)),
    files:Array.isArray(p.files) ? p.files : [],
    idempotency_key:p.idempotency_key || p.idempotencyKey || ''
  };
}
function saveSiteRequestFiles(cms, externalId, files=[]){
  ensureOneCModule(cms);
  const out = [];
  if(!Array.isArray(files) || !files.length) return out;
  const maxFiles = Math.max(0, ONE_C_MAX_FILES_PER_REQUEST);
  const maxBytes = Math.max(1, ONE_C_MAX_FILE_SIZE_MB) * 1024 * 1024;
  if(files.length > maxFiles) throw makePublicError(`Too many files: maximum ${maxFiles}`, 400);
  const prepared = [];
  for(const file of files){
    const original = safeName(file.filename || file.name || 'attachment');
    const ext = path.extname(original).toLowerCase();
    if(!SITE_REQUEST_FILE_EXTS.has(ext)) throw makePublicError(`Forbidden file extension: ${ext}`, 400);
    const dataUrl = file.dataUrl || file.fileDataUrl || file.content || '';
    if(!dataUrl || !String(dataUrl).startsWith('data:')) continue;
    const parsed = dataUrlToBuffer(dataUrl);
    const mimeType = file.mime_type || file.mime || parsed.mime;
    if(!SITE_REQUEST_MIME.has(String(mimeType).toLowerCase())) throw makePublicError(`Forbidden file type: ${mimeType}`, 400);
    if(parsed.buffer.length > maxBytes) throw makePublicError(`File too large: ${original}. Maximum ${ONE_C_MAX_FILE_SIZE_MB} MB`, 413);
    prepared.push({original, mimeType, buffer:parsed.buffer});
  }
  if(!prepared.length) return out;
  const year = new Date().getFullYear();
  const month = String(new Date().getMonth()+1).padStart(2,'0');
  const dir = path.join(SITE_REQUEST_UPLOAD_DIR, String(year), month, externalId);
  fs.mkdirSync(dir, {recursive:true});
  const written = [];
  try {
    for(const item of prepared){
      const stored = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${item.original}`;
      const storedPath = path.join(dir, stored);
      fs.writeFileSync(storedPath, item.buffer);
      written.push(storedPath);
      const rec = { id:crypto.randomUUID(), external_id:externalId, filename:item.original, stored_path:storedPath, mime_type:item.mimeType, size_bytes:item.buffer.length, created_at:nowIso() };
      cms.siteRequestFiles.unshift(rec);
      out.push(rec);
    }
  } catch(err){
    for(const filePath of written){ try { if(fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch {} }
    throw err;
  }
  return out;
}
function logOneC(cms, externalId, direction, requestJson, responseJson, status='ok', error=''){
  ensureOneCModule(cms);
  cms.oneCSyncLogs.unshift({ id:crypto.randomUUID(), external_id:externalId || '', direction, request_json:stripBinaryPayload(stablePayload(requestJson || {})), response_json:stripBinaryPayload(stablePayload(responseJson || {})), status, error:String(error || ''), created_at:nowIso() });
  if(cms.oneCSyncLogs.length > 5000) cms.oneCSyncLogs = cms.oneCSyncLogs.slice(0, 5000);
}
function createSiteRequest(cms, payload, opts={}){
  ensureOneCModule(cms);
  const data = normalizeSiteRequestPayload(payload, opts);
  const dedupe = requestDedupeKey(data);
  const windowMs = opts.dedupeWindowMs || 15 * 60 * 1000;
  const recent = cms.siteRequests.find(r => r.dedupe_key === dedupe && (Date.now() - new Date(r.created_at).getTime()) < windowMs);
  if(recent) return {record:recent, duplicate:true};
  const now = nowIso();
  const externalId = generatedExternalId(cms);
  const record = {
    id:crypto.randomUUID(), external_id:externalId, form_type:data.form_type, client_name:data.client_name,
    contact_person:data.contact_person, phone:data.phone, email:data.email, company:data.company, subject:data.subject,
    message:data.message, payload_json:stripFilesFromPayload(data.payload_json), dedupe_key:dedupe, status:'pending_1c',
    one_c_document_number:'', one_c_document_id:'', attempt_count:0, last_error:'', next_retry_at:now,
    created_at:now, updated_at:now, sent_to_1c_at:'', registered_in_1c_at:'', manual_processed_at:'', locked_at:'', locked_by:''
  };
  const savedFiles = saveSiteRequestFiles(cms, externalId, data.files || []);
  record.files = savedFiles.map(f => ({id:f.id, filename:f.filename, mime_type:f.mime_type, size_bytes:f.size_bytes, created_at:f.created_at}));
  cms.siteRequests.unshift(record);
  logOneC(cms, externalId, 'site_request_created', {form_type:record.form_type, payload:stripFilesFromPayload(record.payload_json)}, {status:record.status}, 'ok');
  return {record, duplicate:false};
}
function isValidOneCTokenConfig(){
  const token = String(ONE_C_API_TOKEN || '').trim();
  const bad = new Set(['CHANGE_ME_1C_SECRET_TOKEN','CHANGE_ME_LONG_RANDOM_1C_TOKEN','CHANGE_ME_LONG_RANDOM_1C_TOKEN_HERE','']);
  return Boolean(token && !bad.has(token) && !/^CHANGE_ME/i.test(token) && token.length >= 32);
}
function authOneC(req, res){
  if(!ONE_C_INTEGRATION_ENABLED){ json(res, 503, {success:false, error:'1C integration disabled'}); return false; }
  if(!isValidOneCTokenConfig()){
    json(res, 503, {success:false, error:'1C API token is not configured securely'});
    return false;
  }
  const header = String(req.headers.authorization || '');
  const match = header.match(/^Bearer\s+(.+)$/i);
  if(!match){ json(res, 401, {success:false, error:'Unauthorized 1C API'}); return false; }
  const provided = Buffer.from(match[1]);
  const expected = Buffer.from(ONE_C_API_TOKEN);
  if(provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)){
    json(res, 401, {success:false, error:'Unauthorized 1C API'});
    return false;
  }
  return true;
}
function resetStaleLocks(cms){
  ensureOneCModule(cms);
  const threshold = Date.now() - ONE_C_LOCK_TIMEOUT_MINUTES * 60 * 1000;
  for(const r of cms.siteRequests){
    if(r.status === 'locked_for_1c' && r.locked_at && new Date(r.locked_at).getTime() < threshold){
      r.status = 'error_retry';
      r.last_error = '1C lock timeout; request returned to retry queue';
      r.next_retry_at = nowIso();
      r.locked_at = '';
      r.locked_by = '';
      r.updated_at = nowIso();
      logOneC(cms, r.external_id, 'lock_timeout', {locked_at:r.locked_at}, {status:r.status}, 'warning', r.last_error);
    }
  }
}
function siteRequestForOneC(cms, r, req){
  const host = `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host || 'localhost'}`;
  const files = (cms.siteRequestFiles || []).filter(f => f.external_id === r.external_id).map(f => ({
    id:f.id, filename:f.filename, mime_type:f.mime_type, size_bytes:f.size_bytes, created_at:f.created_at,
    download_url:`${host}/api/1c/requests/${encodeURIComponent(r.external_id)}/files/${encodeURIComponent(f.id)}`
  }));
  return {
    external_id:r.external_id, form_type:r.form_type, client_name:r.client_name, contact_person:r.contact_person,
    phone:r.phone, email:r.email, company:r.company, subject:r.subject, message:r.message,
    payload:stripFilesFromPayload(r.payload_json || {}), files, created_at:r.created_at
  };
}
function classifyOneCError(payload){
  const err = String(payload.error || payload.message || '').toLowerCase();
  if(payload.temporary === true) return 'error_retry';
  if(payload.temporary === false) return 'error_manual';
  if(/timeout|врем|temporary|network|сеть|соедин|connection|unavailable|недоступ|wi-?fi|internet|интернет/i.test(err)) return 'error_retry';
  return 'error_manual';
}
function retryDelayMinutes(attempt){
  return Math.min(60, Math.max(5, Math.pow(2, Math.min(Number(attempt || 1), 4)) * 5));
}
function siteRequestAdminFile(cms, externalId, fileId){
  ensureOneCModule(cms);
  const f = (cms.siteRequestFiles || []).find(x => x.external_id === externalId && x.id === fileId);
  if(!f) return null;
  if(!fs.existsSync(f.stored_path) || !fs.statSync(f.stored_path).isFile()) return null;
  return f;
}

function cleanupOneCStorage(cms){
  ensureOneCModule(cms);
  const now = Date.now();
  const fileCutoff = now - 90 * 24 * 60 * 60 * 1000;
  for(const r of cms.siteRequests){
    if(r.status === 'registered_in_1c' && r.registered_in_1c_at && new Date(r.registered_in_1c_at).getTime() < fileCutoff){
      const files = (cms.siteRequestFiles || []).filter(f => f.external_id === r.external_id);
      for(const f of files){ try { if(f.stored_path && fs.existsSync(f.stored_path)) fs.unlinkSync(f.stored_path); } catch {} }
      cms.siteRequestFiles = (cms.siteRequestFiles || []).filter(f => f.external_id !== r.external_id);
      r.files = [];
      r.updated_at = nowIso();
    }
  }
  const logCutoff = now - 180 * 24 * 60 * 60 * 1000;
  cms.oneCSyncLogs = (cms.oneCSyncLogs || []).filter(l => !l.created_at || new Date(l.created_at).getTime() >= logCutoff);
}

const enterpriseApi = require('./src/enterprise-api').create({ROOT,readCms,readBody,json,apiError,userFromRequest,withCmsWriteLock,auditAccount,publicUser,authLimit,serveFile});
const studioApi = require('./src/studio-api').create({ROOT,readCms,readBody,json,apiError,userFromRequest});
async function handleApi(req, res, url){
  const cms = readCms();
  res.setHeader('Cache-Control','private, no-store, max-age=0');
  res.setHeader('Vary','Cookie');
  if(await studioApi(req,res,url))return;
  if(await enterpriseApi(req,res,url))return;
  if(url.pathname.startsWith('/api/online/') || url.pathname.startsWith('/api/rtc/')) return json(res,404,{ok:false,error:'This legacy online-learning API is retired'});
  if(url.pathname.startsWith('/api/admin/online')) return json(res,404,{ok:false,error:'Legacy online-learning administration is retired'});
  if(req.method === 'GET' && url.pathname === '/api/cms') {
    ensureDocumentModule(cms);ensureOneCModule(cms);
    const user=userFromRequest(req,cms);
    if(url.searchParams.get('preview')==='draft' && Access.permissions(user).cms){
      const draft=readAccountDraft(user);
      if(draft)return json(res,200,sanitizeCmsForPublic(mergeAdminCmsPayload(cms,draft,user),req));
    }
    return json(res,200,sanitizeCmsForPublic(cms,req));
  }
  if(/^\/api\/tests?(?:\/|$)/.test(url.pathname)&&!Enterprise.pageAllowed(cms,'/tests',userFromRequest(req,cms)))return apiError(res,404,'NOT_FOUND','Not found');
  if(/^\/api\/tests?(?:\/|$)/.test(url.pathname)){
    const user=userFromRequest(req,cms);
    if(!Access.permissions(user).tests)return apiError(res,user?403:401,user?'TESTS_FORBIDDEN':'AUTH_REQUIRED','Tests are restricted to authorised staff');
    if(req.method==='GET'){
      const list=sanitizeCmsForPublic(cms,req).tests;
      if(url.pathname==='/api/tests')return json(res,200,{ok:true,tests:list});
      const item=list.find(t=>t.id===url.pathname.split('/')[3]);
      return item?json(res,200,{ok:true,test:item}):apiError(res,404,'NOT_FOUND','Test not found');
    }
  }
  if(url.pathname.startsWith('/api/admin/') && !['/api/admin/check','/api/admin/login','/api/admin/logout'].includes(url.pathname)){
    if(!restrictAdminEndpoint(req,res,url,cms))return;
  }
  if(url.pathname.startsWith('/api/1c/')) {
    if(!authOneC(req, res)) return;
    ensureOneCModule(cms);
    if(req.method === 'GET' && url.pathname === '/api/1c/requests/pending') {
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || ONE_C_PENDING_LIMIT || 20)));
      const result = await withCmsWriteLock(async freshCms => {
        ensureOneCModule(freshCms);
        resetStaleLocks(freshCms);
        cleanupOneCStorage(freshCms);
        const eligible = freshCms.siteRequests
          .filter(r => ['pending_1c','error_retry'].includes(r.status) && oneCNowReached(r.next_retry_at))
          .sort((a,b) => String(a.created_at).localeCompare(String(b.created_at)))
          .slice(0, limit);
        const now = nowIso();
        const processorId = '1c_pull_' + crypto.randomBytes(5).toString('hex');
        const items = eligible.map(r => {
          r.status = 'locked_for_1c';
          r.locked_at = now;
          r.locked_by = processorId;
          r.sent_to_1c_at = now;
          r.updated_at = now;
          r.attempt_count = Number(r.attempt_count || 0) + 1;
          return siteRequestForOneC(freshCms, r, req);
        });
        logOneC(freshCms, '', 'site_to_1c_pull', {limit}, {count:items.length, external_ids:items.map(i=>i.external_id)}, 'ok');
        return {items};
      });
      return json(res, 200, {success:true, items:result.items});
    }
    const fileMatch = url.pathname.match(/^\/api\/1c\/requests\/([^/]+)\/files\/([^/]+)$/);
    if(req.method === 'GET' && fileMatch) {
      const externalId = decodeURIComponent(fileMatch[1]);
      const fileId = decodeURIComponent(fileMatch[2]);
      const f = siteRequestAdminFile(cms, externalId, fileId);
      if(!f) return json(res, 404, {success:false, error:'File not found'});
      return serveFile(res, f.stored_path);
    }
    if(req.method === 'POST' && url.pathname === '/api/1c/requests/result') {
      const payload = await readBody(req, 5_000_000);
      const externalId = String(payload.external_id || '').trim();
      if(payload.success === true && !payload.one_c_document_number && !payload.one_c_document_id){
        await withCmsWriteLock(async freshCms => {
          ensureOneCModule(freshCms);
          logOneC(freshCms, externalId, 'one_c_result', payload, {error:'one_c_document_number or one_c_document_id is required'}, 'error', 'one_c_document_number or one_c_document_id is required');
        });
        return json(res, 400, {success:false, error:'one_c_document_number or one_c_document_id is required'});
      }
      const result = await withCmsWriteLock(async freshCms => {
        ensureOneCModule(freshCms);
        const r = freshCms.siteRequests.find(x => x.external_id === externalId);
        if(!r){
          logOneC(freshCms, externalId, 'one_c_result', payload, {error:'external_id not found'}, 'error', 'external_id not found');
          return {statusCode:404, body:{success:false, error:'external_id not found'}};
        }
        const now = nowIso();
        if(payload.success === true) {
          r.status = 'registered_in_1c';
          r.one_c_document_number = String(payload.one_c_document_number || '');
          r.one_c_document_id = String(payload.one_c_document_id || '');
          r.registered_in_1c_at = now;
          r.last_error = '';
          r.next_retry_at = '';
        } else {
          const status = classifyOneCError(payload);
          r.status = status;
          r.last_error = String(payload.error || payload.message || '1C processing error').slice(0, 4000);
          r.next_retry_at = status === 'error_retry' ? addMinutes(now, retryDelayMinutes(r.attempt_count)) : '';
        }
        r.locked_at = '';
        r.locked_by = '';
        r.updated_at = now;
        logOneC(freshCms, externalId, 'one_c_result', payload, {status:r.status, one_c_document_number:r.one_c_document_number || '', next_retry_at:r.next_retry_at || ''}, payload.success === true ? 'ok' : 'error', r.last_error || '');
        return {statusCode:200, body:{success:true, status:r.status, item:publicSiteRequestRecord(r)}};
      });
      return json(res, result.statusCode, result.body);
    }
    return json(res, 404, {success:false, error:'1C API route not found'});
  }

  if(req.method === 'GET' && url.pathname === '/api/certificates/verify') {
    const number=String(url.searchParams.get('number')||'').trim();
    if(!number) return json(res,400,{ok:false,found:false,error:'Certificate number is required'});
    const normalized=number.toLowerCase().replace(/\s+/g,'');
    const certificate=(cms.certificates||[]).find(c=>[c.number,c.id,c.qrNumber,c.qr].filter(Boolean).some(v=>String(v).toLowerCase().replace(/\s+/g,'')===normalized));
    if(!certificate) return json(res,200,{ok:true,found:false});
    const safe={...certificate}; delete safe.privateNotes; delete safe.internal;
    return json(res,200,{ok:true,found:true,certificate:safe});
  }

  if(req.method==='GET'&&url.pathname==='/api/admin/check'){
    const user=userFromRequest(req,cms),permissions=Access.permissions(user);
    return json(res,200,{ok:permissions.cms,user:publicUser(user),permissions,tabs:Access.adminTabs(user)});
  }
  if(req.method==='GET'&&url.pathname==='/api/auth/config')return json(res,200,{ok:true,googleClientIdConfigured:Boolean(GOOGLE_CLIENT_ID),googleClientSecretConfigured:Boolean(GOOGLE_CLIENT_SECRET),emailPasswordEnabled:true,demoGoogleEnabled:false,unifiedLogin:true});
  if(req.method==='GET'&&url.pathname==='/api/auth/status'){
    const user=userFromRequest(req,cms);return json(res,200,{ok:true,user:publicUser(user),permissions:Access.permissions(user)});
  }
  if(req.method==='POST'&&['/api/auth/logout','/api/admin/logout'].includes(url.pathname)){
    const sid=parseCookies(req).kamiran_user;if(sid)userSessions.delete(sid);
    return json(res,200,{ok:true},{'Set-Cookie':[cookieString(req,'kamiran_user','',{maxAge:0}),cookieString(req,'kamiran_admin','',{maxAge:0})]});
  }
  if(req.method==='POST'&&url.pathname==='/api/auth/register'){
    if(!authLimit(req,res,'register'))return;
    const payload=await readBody(req,500_000),email=normalizeEmail(payload.email),password=String(payload.password||'');
    const firstName=Access.cleanName(payload.firstName),lastName=Access.cleanName(payload.lastName);
    const ne=Access.nameError(firstName,lastName);if(ne)return apiError(res,400,ne,'First name and last name are required');
    if(!isValidEmail(email)||email.length>254)return apiError(res,400,'EMAIL_INVALID','Valid email is required');
    if(passwordPolicy(password))return apiError(res,400,'PASSWORD_INVALID',passwordPolicy(password));
    const result=await withCmsWriteLock(async fresh=>{
      fresh.users=fresh.users||[];
      if(fresh.users.some(u=>normalizeEmail(u.email)===email))return null;
      const hp=hashPassword(password),user=normalizeUser({firstName,lastName,email,role:'user',provider:'local',providers:['local']});
      Object.assign(user,{passwordSalt:hp.salt,passwordHash:hp.hash,emailVerified:false});
      fresh.users.unshift(user);auditAccount(fresh,user,'register','Local account registered');return user;
    });
    if(!result)return apiError(res,409,'EMAIL_EXISTS','An account with this email already exists');
    return json(res,201,{ok:true,user:publicUser(result),redirectTo:Access.afterLogin(result)},{'Set-Cookie':createUserSession(req,result)});
  }
  if(req.method==='POST'&&url.pathname==='/api/auth/login'){
    const payload=await readBody(req,500_000),email=normalizeEmail(payload.email);
    if(!authLimit(req,res,'login',email)||!authLimit(req,res,'login-ip'))return;
    const user=(cms.users||[]).find(u=>normalizeEmail(u.email)===email);
    if(!Access.active(user)||!verifyPassword(payload.password,user))return apiError(res,401,'INVALID_CREDENTIALS','Invalid email or password');
    const host=String(req.headers.host||'').split(':')[0];
    const isLocal=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
    if(user.bootstrapLocalOnly && (!isLocal||!['localhost','127.0.0.1','['].includes(host)||req.headers['x-forwarded-for']))return apiError(res,403,'INITIAL_LOCAL_ONLY','Change the initial password from localhost before publishing the site');
    clearAuthLimit(req,'login',email);clearAuthLimit(req,'login-ip');
    return json(res,200,{ok:true,user:publicUser(user),redirectTo:Access.afterLogin(user)},{'Set-Cookie':createUserSession(req,user)});
  }
  if(req.method==='POST'&&url.pathname==='/api/auth/profile'){
    const user=userFromRequest(req,cms);if(!user)return apiError(res,401,'AUTH_REQUIRED','Authentication required');
    const payload=await readBody(req,500_000),firstName=Access.cleanName(payload.firstName),lastName=Access.cleanName(payload.lastName);
    const ne=Access.nameError(firstName,lastName);if(ne)return apiError(res,400,ne,'First name and last name are required');
    const email=payload.email===undefined?user.email:normalizeEmail(payload.email);
    if(!isValidEmail(email)||email.length>254)return apiError(res,400,'EMAIL_INVALID','Valid email is required');
    if(email!==user.email&&!verifyPassword(payload.currentPassword,user))return apiError(res,400,'CURRENT_PASSWORD_INVALID','Enter your current password to change email');
    const result=await withCmsWriteLock(async fresh=>{
      const u=(fresh.users||[]).find(x=>x.id===user.id);if(!u)return null;
      if(fresh.users.some(x=>x.id!==u.id&&normalizeEmail(x.email)===email))return {conflict:true};
      if(email!==u.email)u.emailVerified=false;
      Object.assign(u,{firstName,lastName,name:firstName+' '+lastName,email,updatedAt:new Date().toISOString()});
      auditAccount(fresh,u,'profile_update','Profile updated');return u;
    });
    if(result?.conflict)return apiError(res,409,'EMAIL_EXISTS','An account with this email already exists');
    return json(res,200,{ok:true,user:publicUser(result),redirectTo:Access.afterLogin(result)});
  }
  if(req.method==='POST'&&url.pathname==='/api/auth/change-password'){
    const user=userFromRequest(req,cms);if(!user)return apiError(res,401,'AUTH_REQUIRED','Authentication required');
    const payload=await readBody(req,500_000),password=String(payload.password||'');
    if(!authLimit(req,res,'password',user.id))return;
    if(user.passwordHash&&!verifyPassword(payload.currentPassword,user))return apiError(res,400,'CURRENT_PASSWORD_INVALID','Current password is incorrect');
    if(passwordPolicy(password))return apiError(res,400,'PASSWORD_INVALID',passwordPolicy(password));
    if(user.passwordHash&&verifyPassword(password,user))return apiError(res,400,'PASSWORD_UNCHANGED','Choose a different password');
    const result=await withCmsWriteLock(async fresh=>{
      const u=(fresh.users||[]).find(x=>x.id===user.id),hp=hashPassword(password);
      Object.assign(u,{passwordSalt:hp.salt,passwordHash:hp.hash,mustChangePassword:false,bootstrapLocalOnly:false,updatedAt:new Date().toISOString()});
      u.providers=[...new Set([...(u.providers||[]),'local'])];
      delete u.passwordResetTokenHash;delete u.passwordResetExpiresAt;
      auditAccount(fresh,u,'password_change','Password changed; prior sessions revoked');return u;
    });
    invalidateUserSessions(user.id);clearAuthLimit(req,'password',user.id);
    return json(res,200,{ok:true,user:publicUser(result),redirectTo:Access.afterLogin(result)},{'Set-Cookie':createUserSession(req,result)});
  }
  if(req.method==='POST'&&url.pathname==='/api/auth/forgot-password'){
    if(!authLimit(req,res,'forgot'))return;
    const payload=await readBody(req,500_000),email=normalizeEmail(payload.email);
    // No mail transport exists in this build. Never expose reset tokens over the public API,
    // even when an old .env still contains DEV_SHOW_RESET_LINK=true.
    await withCmsWriteLock(async fresh=>{
      const u=(fresh.users||[]).find(x=>normalizeEmail(x.email)===email&&Access.active(x));
      if(u){u.passwordRecoveryRequestedAt=new Date().toISOString();auditAccount(fresh,u,'recovery_requested','User requested an administrator-assisted password reset');}
    });
    return json(res,200,{ok:true,code:'RECOVERY_REQUESTED',message:'Request recorded. Contact the training centre to verify your identity.'});
  }
  if(req.method==='POST'&&url.pathname==='/api/auth/reset-password'){
    const payload=await readBody(req,500_000),password=String(payload.password||'');
    if(passwordPolicy(password))return apiError(res,400,'PASSWORD_INVALID',passwordPolicy(password));
    if(!authLimit(req,res,'reset'))return;
    const token=String(payload.token||'');let changed=null;
    await withCmsWriteLock(async fresh=>{
      const u=(fresh.users||[]).find(x=>Access.active(x)&&x.passwordResetTokenHash===sha256(token)&&new Date(x.passwordResetExpiresAt||0).getTime()>Date.now());
      if(!u||token.length<32)return;
      const hp=hashPassword(password);Object.assign(u,{passwordSalt:hp.salt,passwordHash:hp.hash,mustChangePassword:false,bootstrapLocalOnly:false});
      delete u.passwordResetTokenHash;delete u.passwordResetExpiresAt;invalidateUserSessions(u.id);changed=u;
    });
    return changed?json(res,200,{ok:true}):apiError(res,400,'RESET_INVALID','Reset link is invalid or expired');
  }
  if(url.pathname==='/api/auth/demo-google')return apiError(res,404,'NOT_FOUND','Demo login is disabled');
  if(req.method==='GET'&&url.pathname==='/api/auth/google/start'){
    if(!GOOGLE_CLIENT_ID||!GOOGLE_CLIENT_SECRET)return redirect(res,'/login?error=GOOGLE_NOT_CONFIGURED');
    for(const [key,v] of oauthStates)if(v.expires<Date.now())oauthStates.delete(key);
    const st=crypto.randomBytes(32).toString('hex'),verifier=crypto.randomBytes(32).toString('base64url');
    const local=userFromRequest(req,cms);
    oauthStates.set(st,{expires:Date.now()+10*60*1000,verifier,linkUserId:url.searchParams.get('link')==='1'&&local?local.id:null});
    const authUrl=new URL('https://accounts.google.com/o/oauth2/v2/auth');
    for(const [key,value] of Object.entries({client_id:GOOGLE_CLIENT_ID,redirect_uri:GOOGLE_REDIRECT_URI,response_type:'code',scope:'openid email profile',state:st,prompt:'select_account',code_challenge:crypto.createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'}))authUrl.searchParams.set(key,value);
    return redirect(res,authUrl.toString(),{'Set-Cookie':cookieString(req,'google_oauth_state',st,{maxAge:600})});
  }
  if(req.method==='GET'&&url.pathname==='/api/auth/google/callback'){
    const cookieState=parseCookies(req).google_oauth_state,stateParam=url.searchParams.get('state'),entry=oauthStates.get(stateParam),code=url.searchParams.get('code');
    if(!entry||!code||!cookieState||cookieState!==stateParam||entry.expires<Date.now())return redirect(res,'/login?error=GOOGLE_STATE_INVALID');
    oauthStates.delete(stateParam);
    try{
      const body=querystring.stringify({code,client_id:GOOGLE_CLIENT_ID,client_secret:GOOGLE_CLIENT_SECRET,redirect_uri:GOOGLE_REDIRECT_URI,grant_type:'authorization_code',code_verifier:entry.verifier});
      const token=await httpsRequest('POST','https://oauth2.googleapis.com/token',body,{'Content-Type':'application/x-www-form-urlencoded','Content-Length':Buffer.byteLength(body)});
      if(token.status!==200)throw new Error('TOKEN_EXCHANGE_FAILED');
      const tokenData=JSON.parse(token.body);if(!tokenData.access_token)throw new Error('TOKEN_MISSING');
      const info=await httpsRequest('GET','https://openidconnect.googleapis.com/v1/userinfo','',{'Authorization':'Bearer '+tokenData.access_token});
      if(info.status!==200)throw new Error('USERINFO_FAILED');
      const local=userFromRequest(req,readCms());
      const user=await withCmsWriteLock(async fresh=>resolveGoogleAccount(fresh,JSON.parse(info.body),entry.linkUserId&&local?.id===entry.linkUserId?local.id:null));
      return redirect(res,Access.afterLogin(user),{'Set-Cookie':[createUserSession(req,user),cookieString(req,'google_oauth_state','',{maxAge:0})]});
    }catch(e){return redirect(res,'/login?error='+encodeURIComponent(e.code||'GOOGLE_FAILED'),{'Set-Cookie':cookieString(req,'google_oauth_state','',{maxAge:0})});}
  }
  if(req.method==='POST'&&url.pathname==='/api/admin/users/save'){
    const actor=userFromRequest(req,cms);if(!Access.permissions(actor).users)return apiError(res,403,'ACCESS_DENIED','Only administrators can change roles');
    const payload=await readBody(req,500_000);
    const result=await withCmsWriteLock(async fresh=>{
      const u=(fresh.users||[]).find(x=>x.id===payload.id);if(!u)throw makePublicError('User not found',404);
      const role=String(payload.role||u.role);
      if(!Access.ROLES.includes(role))throw makePublicError('Invalid role',400);
      if(actor.role!=='superadmin'&&(['superadmin','admin'].includes(u.role)||['superadmin','admin'].includes(role)))throw makePublicError('Only the owner can manage administrators',403);
      const enabled=payload.enabled!==false;
      if(u.id===actor.id&&(role!==u.role||!enabled))throw makePublicError('You cannot remove your own administrative access',409);
      if(u.role==='superadmin'&&(role!=='superadmin'||!enabled)&&fresh.users.filter(x=>x.role==='superadmin'&&Access.active(x)).length<=1)throw makePublicError('The last active owner must be retained',409);
      const firstName=Access.cleanName(payload.firstName||u.firstName),lastName=Access.cleanName(payload.lastName||u.lastName);
      if(Access.nameError(firstName,lastName))throw makePublicError('First name and last name are required',400);
      Object.assign(u,{firstName,lastName,name:firstName+' '+lastName,role,enabled,updatedAt:new Date().toISOString()});
      if(!enabled)invalidateUserSessions(u.id);
      auditAccount(fresh,actor,'user_permissions',u.email+' → '+role+'; '+(enabled?'enabled':'disabled'));return u;
    });
    return json(res,200,{ok:true,user:publicUser(result)});
  }
  if(req.method==='POST'&&url.pathname==='/api/admin/users/reset-password'){
    const actor=userFromRequest(req,cms);if(!Access.permissions(actor).users)return apiError(res,403,'ACCESS_DENIED','Only administrators can reset accounts');
    const payload=await readBody(req,500_000);
    if(!verifyPassword(payload.currentPassword,actor))return apiError(res,400,'CURRENT_PASSWORD_INVALID','Confirm your current password');
    const password=crypto.randomBytes(18).toString('base64url');
    const user=await withCmsWriteLock(async fresh=>{
      const u=(fresh.users||[]).find(x=>x.id===payload.id);if(!u)throw makePublicError('User not found',404);
      if(u.id===actor.id)throw makePublicError('Use your profile to change your own password',400);
      if(actor.role!=='superadmin'&&['admin','superadmin'].includes(u.role))throw makePublicError('Only the owner can reset an administrator',403);
      const hp=hashPassword(password);Object.assign(u,{passwordHash:hp.hash,passwordSalt:hp.salt,mustChangePassword:true});
      delete u.passwordResetTokenHash;delete u.passwordResetExpiresAt;invalidateUserSessions(u.id);
      auditAccount(fresh,actor,'admin_password_reset',u.email);return u;
    });
    return json(res,200,{ok:true,temporaryPassword:password,user:publicUser(user)});
  }
  if(req.method === 'POST' && url.pathname === '/api/rtc/send') {
    if(!rtcAccessAllowed(cms, req)) return json(res, 403, {ok:false, error:'Видеокомната доступна только онлайн-слушателям, преподавателям и администратору.'});
    const payload = await readBody(req, 1_000_000);
    const room = String(payload.room || 'kamiran-classroom').slice(0,80);
    const from = String(payload.client || '').slice(0,80);
    if(!from) return json(res, 400, {ok:false, error:'client is required'});
    const record = { seq: rtcSeq++, room, from, to: String(payload.to || '').slice(0,80), type: String(payload.type || ''), payload: payload.payload || {}, createdAt: Date.now() };
    rtcMessages.push(record);
    const cutoff = Date.now() - 10 * 60 * 1000;
    while(rtcMessages.length && rtcMessages[0].createdAt < cutoff) rtcMessages.shift();
    return json(res, 200, {ok:true, seq:record.seq});
  }
  if(req.method === 'GET' && url.pathname === '/api/rtc/poll') {
    if(!rtcAccessAllowed(cms, req)) return json(res, 403, {ok:false, error:'Видеокомната доступна только онлайн-слушателям, преподавателям и администратору.'});
    const room = String(url.searchParams.get('room') || 'kamiran-classroom').slice(0,80);
    const client = String(url.searchParams.get('client') || '').slice(0,80);
    const since = Number(url.searchParams.get('since') || 0);
    const messages = rtcMessages.filter(m => m.room === room && m.seq > since && m.from !== client && (!m.to || m.to === client)).slice(-100);
    const next = messages.length ? messages[messages.length - 1].seq : since;
    return json(res, 200, {ok:true, since:next, messages});
  }
  
  if(req.method === 'POST' && url.pathname === '/api/online/lesson/complete') {
    const payload = await readBody(req, 1_000_000);
    const result = await withCmsWriteLock(async freshCms => {
      const ctx = onlineAccessContext(freshCms, req, payload);
      if(ctx.statusCode) return ctx;
      if(ctx.step.type !== 'lesson') return {statusCode:400, body:{ok:false, error:'Этот шаг не является уроком.'}};
      if(!ctx.progress.completedSteps.includes(ctx.step.id)) ctx.progress.completedSteps.push(ctx.step.id);
      ctx.progress.updatedAt = new Date().toISOString();
      return {statusCode:200, body:{ok:true, progress:ctx.progress}};
    });
    return json(res, result.statusCode, result.body);
  }

  if(req.method === 'POST' && url.pathname === '/api/online/test/submit') {
    const payload = await readBody(req, 2_000_000);
    const result = await withCmsWriteLock(async freshCms => {
      const ctx = onlineAccessContext(freshCms, req, payload);
      if(ctx.statusCode) return ctx;
      if(ctx.step.type !== 'test') return {statusCode:400, body:{ok:false, error:'Этот шаг не является тестом.'}};
      const testId = ctx.step.testId || payload.testId || '';
      const test = findOnlineTest(freshCms, testId);
      if(!test || String(test.id || '') !== String(ctx.step.testId || '')) return {statusCode:404, body:{ok:false, error:'Тест контрольной точки не найден.'}};
      const course = courseForEnrollment(freshCms, ctx.enrollment);
      if(!resourceMatchesCourseForCms(freshCms, test, course, ctx.enrollment)) return {statusCode:403, body:{ok:false, error:'Этот тест не назначен для выбранной учебной программы.'}};
      const answers = Array.isArray(payload.answers) ? payload.answers : [];
      let correct = 0;
      (test.questions || []).forEach((q, i) => { if(Number(answers[i]) === Number(q.correct)) correct++; });
      const total = Math.max(1, (test.questions || []).length);
      const score = Math.round((correct / total) * 100);
      const prev = ctx.progress.testResults[ctx.step.id] || {};
      const record = { testId:test.id, stepId:ctx.step.id, score, bestScore:Math.max(Number(prev.bestScore || 0), score), correct, total, answers, passed: score >= Number(ctx.program.passScore || 70), attempt:Number(prev.attempt || 0) + 1, submittedAt:new Date().toISOString() };
      ctx.progress.testResults[ctx.step.id] = record;
      ctx.progress.updatedAt = new Date().toISOString();
      return {statusCode:200, body:{ok:true, result:record, progress:ctx.progress, correct, total}};
    });
    return json(res, result.statusCode, result.body);
  }

  if(req.method === 'POST' && url.pathname === '/api/test/submit') {
    const user=userFromRequest(req,cms); if(!user) return json(res,401,{ok:false,error:'Authentication required'});
    const payload=await readBody(req,2_000_000); const test=(cms.tests||[]).find(t=>t.id===payload.testId&&t.enabled!==false); if(!test)return json(res,404,{ok:false,error:'Test not found'});
    const answers=Array.isArray(payload.answers)?payload.answers:[]; let correct=0; (test.questions||[]).forEach((q,i)=>{if(answers[i]!==undefined&&answers[i]!==null&&String(answers[i])!==''&&Number.isInteger(Number(answers[i]))&&Number(answers[i])===Number(q.correct))correct++;});
    const total=Math.max(1,(test.questions||[]).length); const score=Math.round(correct/total*100); const passScore=Number(test.passScore||70);
    const result={id:crypto.randomUUID(),userId:user.id,userEmail:user.email,testId:test.id,courseId:test.courseId||(test.courseIds||[])[0]||'',score,correct,total,answers,passed:score>=passScore,passScore,submittedAt:new Date().toISOString(),reset:false};
    await withCmsWriteLock(async freshCms=>{freshCms.testResults=freshCms.testResults||[];freshCms.testResults.unshift(result);});
    return json(res,200,{ok:true,result:{id:result.id,score,correct,total,passed:result.passed,passScore}});
  }

if(req.method === 'POST' && url.pathname === '/api/contact') {
    let payload;
    try {
      payload = await readBody(req, 24_000_000);
      const result = await withCmsWriteLock(async freshCms => {
        ensureOneCModule(freshCms);
        const {record:siteRequest, duplicate} = createSiteRequest(freshCms, payload, {form_type: payload.form_type || payload.formType || (payload.course ? 'training_request' : 'contact_request')});
        const legacyRecord = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), external_id:siteRequest.external_id, ...stripBinaryPayload(payload) };
        freshCms.requests = freshCms.requests || [];
        if(!duplicate) freshCms.requests.unshift(legacyRecord);
        return {siteRequest, duplicate, legacyRecord};
      });
      return json(res, result.duplicate ? 200 : 201, {ok:true, message:`Ваша заявка принята. Номер заявки: ${result.siteRequest.external_id}`, external_id:result.siteRequest.external_id, duplicate:result.duplicate, record:result.legacyRecord, siteRequest:publicSiteRequestRecord(result.siteRequest)});
    } catch(err) {
      return json(res, err.statusCode || 400, {ok:false, error:err.publicMessage || err.message || 'Request rejected'});
    }
  }
  if(url.pathname==='/api/admin/login')return apiError(res,410,'UNIFIED_LOGIN_REQUIRED','Use the standard email and password login');
  if(req.method === 'POST' && url.pathname === '/api/admin/file/upload') {
    if(!requireAdmin(req, res)) return;
    const payload = await readBody(req);
    const src = saveDataUrl(payload.fileDataUrl || '');
    return json(res, 200, {ok:true, src});
  }

  if(req.method === 'POST' && url.pathname === '/api/forms/submit') {
    const user = userFromRequest(req, cms);
    if(!user) return json(res, 401, {ok:false, error:'Сначала войдите или зарегистрируйтесь, чтобы отправить форму.'});
    let payload;
    try {
      payload = await readBody(req, 12_000_000);
      const result = await withCmsWriteLock(async freshCms => {
        const freshUser = userFromRequest(req, freshCms) || user;
        const dm = ensureDocumentModule(freshCms);
        const form = dm.forms.find(f => (f.id === payload.formId || f.slug === payload.formSlug) && f.visibility !== 'admin');
        if(!form || !form.is_active) { const e = makePublicError('Form not found', 404); throw e; }
        const record = { id:'sub_'+crypto.randomBytes(6).toString('hex'), form_id:form.id, submitted_by_user_id:freshUser.id, user_email:freshUser.email || '', user_name:freshUser.name || '', status:'submitted', answers_json:normalizeDocumentAnswers(form, payload.answers || {}), admin_answers_json:{}, created_at:new Date().toISOString(), updated_at:new Date().toISOString() };
        dm.submissions.unshift(record);
        const sitePayload = { form_type:'document_form', client_name:freshUser.name || '', contact_person:freshUser.name || '', email:freshUser.email || '', subject:form.title || form.slug || 'Document form', message:'Document form submitted', payload_json:{form_id:form.id, submission_id:record.id, answers:record.answers_json}, idempotency_key:`document_form:${form.id}:${record.id}` };
        const {record:siteRequest} = createSiteRequest(freshCms, sitePayload, {form_type:'document_form', payload_json:sitePayload.payload_json, dedupeWindowMs:0});
        record.external_id = siteRequest.external_id;
        return {record, siteRequest};
      });
      return json(res, 200, {ok:true, submission:result.record, external_id:result.siteRequest.external_id, siteRequest:publicSiteRequestRecord(result.siteRequest)});
    } catch(err) {
      return json(res, err.statusCode || 400, {ok:false, error:err.publicMessage || err.message || 'Form rejected'});
    }
  }

  if(url.pathname.startsWith('/api/admin/')) {
    if(!requireAdmin(req, res)) return;
    const adminUser=userFromRequest(req,cms);
    if(req.method==='GET'&&url.pathname==='/api/admin/export')return json(res,200,safeAdminCms(cms,adminUser));
    if(req.method==='GET'&&url.pathname==='/api/admin/cms/draft'){
      const draft=readAccountDraft(adminUser);
      return json(res,200,{ok:true,cms:safeAdminCms(draft?mergeAdminCmsPayload(cms,draft,adminUser):cms,adminUser),hasDraft:Boolean(draft),contentRevision:cms.contentRevision||0,draftRevision:draft?._draftRevision||0});
    }
    if(req.method==='POST'&&url.pathname==='/api/admin/cms/draft'){
      const payload=await readBody(req,60_000_000),fresh=readCms(),old=readAccountDraft(adminUser);
      if(payload.contentRevision!==undefined&&payload.contentRevision!==(fresh.contentRevision||0))return apiError(res,409,'CONTENT_CONFLICT','Published content changed. Reload before editing.');
      if(payload.draftRevision!==undefined&&payload.draftRevision!==(old?._draftRevision||0))return apiError(res,409,'DRAFT_CONFLICT','Another tab changed this draft. Reload before editing.');
      const draft=mergeAdminCmsPayload(fresh,payload.cms||payload,adminUser);
      draft._draftRevision=(old?._draftRevision||0)+1;draft._baseRevision=fresh.contentRevision||0;
      auditAccount(draft,adminUser,'draft_save','Content draft saved');writeAccountDraft(adminUser,draft);
      return json(res,200,{ok:true,savedAt:new Date().toISOString(),contentRevision:fresh.contentRevision||0,draftRevision:draft._draftRevision});
    }
    if(req.method==='POST'&&url.pathname==='/api/admin/cms/publish'){
      const payload=await readBody(req,60_000_000),saved=readAccountDraft(adminUser),incoming=payload.cms||saved;
      if(!incoming)return apiError(res,400,'NO_DRAFT','No draft to publish');
      if(payload.draftRevision!==undefined&&payload.draftRevision!==(saved?._draftRevision||0))return apiError(res,409,'DRAFT_CONFLICT','Another tab changed this draft. Reload before editing.');
      const result=await withCmsWriteLock(async fresh=>{
        const expected=payload.contentRevision??incoming._baseRevision;
        if(expected!==undefined&&expected!==(fresh.contentRevision||0))throw makePublicError('Published content changed. Reload before editing.',409);
        const next=mergeAdminCmsPayload(fresh,incoming,adminUser);snapshotCms(fresh,'before_publish');
        next.contentRevision=(fresh.contentRevision||0)+1;delete next._draftRevision;delete next._baseRevision;
        auditAccount(next,adminUser,'publish','CMS published');for(const key of Object.keys(fresh))delete fresh[key];Object.assign(fresh,next);return next;
      });
      try{fs.unlinkSync(adminDraftFile(adminUser));}catch{}
      return json(res,200,{ok:true,publishedAt:new Date().toISOString(),contentRevision:result.contentRevision,draftRevision:0,cms:safeAdminCms(result,adminUser)});
    }
    if(req.method==='GET'&&url.pathname==='/api/admin/cms/history'){
      const full=Access.permissions(adminUser).fullCms;
      const files=full?fs.readdirSync(CMS_HISTORY_DIR).filter(x=>x.endsWith('.json')).sort().reverse().slice(0,50):[];
      return json(res,200,{ok:true,files,auditLog:full?(cms.auditLog||[]).slice(0,200):[]});
    }

    if(req.method === 'GET' && url.pathname === '/api/admin/site-requests/file') {
      ensureOneCModule(cms);
      const externalId = String(url.searchParams.get('external_id') || '');
      const fileId = String(url.searchParams.get('file_id') || '');
      const f = siteRequestAdminFile(cms, externalId, fileId);
      if(!f) return json(res, 404, {ok:false, error:'File not found'});
      return serveFile(res, f.stored_path);
    }
    if(req.method === 'POST' && url.pathname === '/api/admin/site-requests/retry') {
      const payload = await readBody(req, 1_000_000);
      const result = await withCmsWriteLock(async freshCms => {
        ensureOneCModule(freshCms);
        const r = freshCms.siteRequests.find(x => x.external_id === payload.external_id);
        if(!r) return {statusCode:404, body:{ok:false, error:'Request not found'}};
        if(r.status === 'registered_in_1c') return {statusCode:409, body:{ok:false, error:'Registered in 1C requests cannot be retried'}};
        r.status = 'pending_1c';
        r.next_retry_at = nowIso();
        r.locked_at = '';
        r.locked_by = '';
        r.last_error = '';
        r.updated_at = nowIso();
        logOneC(freshCms, r.external_id, 'admin_retry', payload, {status:r.status}, 'ok');
        return {statusCode:200, body:{ok:true, item:r}};
      });
      return json(res, result.statusCode, result.body);
    }
    if(req.method === 'POST' && url.pathname === '/api/admin/site-requests/manual') {
      const payload = await readBody(req, 1_000_000);
      const result = await withCmsWriteLock(async freshCms => {
        ensureOneCModule(freshCms);
        const r = freshCms.siteRequests.find(x => x.external_id === payload.external_id);
        if(!r) return {statusCode:404, body:{ok:false, error:'Request not found'}};
        r.status = 'manual_processed';
        r.manual_processed_at = nowIso();
        r.locked_at = '';
        r.locked_by = '';
        r.updated_at = nowIso();
        r.last_error = payload.note || r.last_error || '';
        logOneC(freshCms, r.external_id, 'admin_manual_processed', payload, {status:r.status}, 'ok');
        return {statusCode:200, body:{ok:true, item:r}};
      });
      return json(res, result.statusCode, result.body);
    }
    if(req.method === 'POST' && url.pathname === '/api/admin/site-requests/status') {
      const payload = await readBody(req, 1_000_000);
      const result = await withCmsWriteLock(async freshCms => {
        ensureOneCModule(freshCms);
        const r = freshCms.siteRequests.find(x => x.external_id === payload.external_id);
        if(!r) return {statusCode:404, body:{ok:false, error:'Request not found'}};
        if(!SITE_REQUEST_STATUSES.has(payload.status)) return {statusCode:400, body:{ok:false, error:'Unknown status'}};
        r.status = payload.status;
        r.updated_at = nowIso();
        if(payload.last_error !== undefined) r.last_error = String(payload.last_error || '');
        if(payload.next_retry_at !== undefined) r.next_retry_at = String(payload.next_retry_at || '');
        logOneC(freshCms, r.external_id, 'admin_status_change', payload, {status:r.status}, 'ok');
        return {statusCode:200, body:{ok:true, item:r}};
      });
      return json(res, result.statusCode, result.body);
    }

    if(req.method === 'POST' && url.pathname === '/api/admin/course/save') {
      const payload = await readBody(req);
      cms.courses = cms.courses || [];
      const idx = cms.courses.findIndex(c => c.id === payload.id || c.code === payload.code);
      const course = normalizedCourse(payload, idx >= 0 ? cms.courses[idx] : {});
      if(idx >= 0) cms.courses[idx] = course; else cms.courses.unshift(course);
      writeCms(cms);
      return json(res, 200, {ok:true, course});
    }
    if(req.method === 'POST' && url.pathname === '/api/admin/course/delete') {
      const payload = await readBody(req);
      cms.courses = (cms.courses || []).filter(c => c.id !== payload.id);
      writeCms(cms);
      return json(res, 200, {ok:true});
    }

    if(req.method === 'POST' && url.pathname === '/api/admin/site/save') {
      return apiError(res,410,'LEGACY_EDITOR_DISABLED','Use the CMS draft/publish API; accounts are managed separately');
    }

    if(req.method === 'POST' && url.pathname === '/api/admin/docs/template/upload') {
      const payload = await readBody(req, 90_000_000);
      ensureDocumentDirs();
      const dm = ensureDocumentModule(cms);
      const file = dataUrlToBuffer(payload.fileDataUrl || '');
      if(!/wordprocessingml\.document|application\/zip|octet-stream/i.test(file.mime) && !String(payload.originalFilename||'').toLowerCase().endsWith('.docx')) throw new Error('Upload DOCX template only');
      const id = payload.id || 'tpl_' + crypto.randomBytes(6).toString('hex');
      const filename = `${id}-${safeName(payload.originalFilename || 'template.docx')}`;
      const filePath = path.join(DOC_TEMPLATE_DIR, filename);
      fs.writeFileSync(filePath, file.buffer);
      const scan = extractDocxFields(filePath);
      let tpl = dm.templates.find(t => t.id === id);
      const now = new Date().toISOString();
      if(!tpl){
        tpl = { id, title:payload.title || 'Новый шаблон', slug:safeName(payload.slug || payload.title || id).toLowerCase(), type:payload.type || defaultTemplateType(), file_path:filePath, file_url:documentDownloadUrl(filePath), original_filename:payload.originalFilename || filename, form_id:payload.formId || '', is_active:true, fields:scan.fields, old_fields:scan.oldFields, created_by:'admin', created_at:now, updated_at:now };
        dm.templates.unshift(tpl);
      } else {
        Object.assign(tpl, { title:payload.title || tpl.title, type:payload.type || tpl.type, form_id:payload.formId || tpl.form_id, file_path:filePath, file_url:documentDownloadUrl(filePath), original_filename:payload.originalFilename || filename, fields:scan.fields, old_fields:scan.oldFields, updated_at:now });
      }
      upsertTemplateFields(dm, id, scan.fields);
      writeCms(cms);
      return json(res, 200, {ok:true, template:tpl, fields:scan.fields, oldFields:scan.oldFields});
    }
    if(req.method === 'POST' && url.pathname === '/api/admin/docs/template/extract') {
      const payload = await readBody(req);
      const dm = ensureDocumentModule(cms);
      const tpl = dm.templates.find(t => t.id === payload.templateId);
      if(!tpl) throw new Error('Template not found');
      const scan = extractDocxFields(tpl.file_path);
      tpl.fields = scan.fields; tpl.old_fields = scan.oldFields; tpl.updated_at = new Date().toISOString();
      upsertTemplateFields(dm, tpl.id, scan.fields);
      writeCms(cms);
      return json(res, 200, {ok:true, fields:scan.fields, oldFields:scan.oldFields, template:tpl});
    }
    if(req.method === 'POST' && url.pathname === '/api/admin/docs/template/deactivate') {
      const payload = await readBody(req);
      const dm = ensureDocumentModule(cms);
      const tpl = dm.templates.find(t => t.id === payload.templateId);
      if(tpl) tpl.is_active = !tpl.is_active;
      writeCms(cms);
      return json(res, 200, {ok:true, template:tpl});
    }
    if(req.method === 'POST' && url.pathname === '/api/admin/docs/save-module') {
      const payload = await readBody(req, 20_000_000);
      cms.documentModule = payload.documentModule || cms.documentModule || {};
      ensureDocumentModule(cms);
      writeCms(cms);
      return json(res, 200, {ok:true, documentModule:cms.documentModule});
    }
    if(req.method === 'POST' && url.pathname === '/api/forms/submit') {
      const payload = await readBody(req, 10_000_000);
      const dm = ensureDocumentModule(cms);
      const form = dm.forms.find(f => f.id === payload.formId || f.slug === payload.formSlug);
      if(!form || !form.is_active) return json(res, 404, {ok:false, error:'Form not found'});
      const user = userFromRequest(req, cms);
      const record = { id:'sub_'+crypto.randomBytes(6).toString('hex'), form_id:form.id, submitted_by_user_id:user && user.id || '', status:'submitted', answers_json:normalizeDocumentAnswers(form, payload.answers || {}), admin_answers_json:normalizeDocumentAnswers(null, payload.adminAnswers || {}), created_at:new Date().toISOString(), updated_at:new Date().toISOString() };
      dm.submissions.unshift(record);
      writeCms(cms);
      return json(res, 200, {ok:true, submission:record});
    }
    if(req.method === 'POST' && url.pathname === '/api/admin/docs/submission/save') {
      const payload = await readBody(req, 10_000_000);
      const dm = ensureDocumentModule(cms);
      const now = new Date().toISOString();
      let sub = dm.submissions.find(s => s.id === payload.id);
      if(!sub){
        const formForNew = ensureDocumentModule(cms).forms.find(f => f.id === (payload.form_id || payload.formId || ''));
        sub = { id:payload.id || 'sub_'+crypto.randomBytes(6).toString('hex'), form_id:payload.form_id || payload.formId || '', submitted_by_user_id:payload.userId || '', status:payload.status || 'draft', answers_json:normalizeDocumentAnswers(formForNew, payload.answers_json || payload.answers || {}), admin_answers_json:normalizeDocumentAnswers(null, payload.admin_answers_json || payload.adminAnswers || {}), created_at:now, updated_at:now };
        dm.submissions.unshift(sub);
      } else {
        sub.form_id = payload.form_id || payload.formId || sub.form_id;
        sub.status = payload.status || sub.status;
        const formForExisting = ensureDocumentModule(cms).forms.find(f => f.id === (payload.form_id || payload.formId || sub.form_id));
        sub.answers_json = normalizeDocumentAnswers(formForExisting, payload.answers_json || payload.answers || sub.answers_json || {});
        sub.admin_answers_json = normalizeDocumentAnswers(null, payload.admin_answers_json || payload.adminAnswers || sub.admin_answers_json || {});
        sub.updated_at = now;
      }
      writeCms(cms);
      return json(res, 200, {ok:true, submission:sub});
    }
    if(req.method === 'POST' && url.pathname === '/api/admin/docs/generate') {
      const payload = await readBody(req, 10_000_000);
      const dm = ensureDocumentModule(cms);
      const record = generateDocxFromTemplate(cms, payload.templateId, payload.submissionId, payload.test ? testData() : (payload.overrideData || {}));
      writeCms(cms);
      return json(res, 200, {ok:true, document:record});
    }
    if(req.method === 'POST' && url.pathname === '/api/admin/docs/package/generate') {
      const payload = await readBody(req, 10_000_000);
      ensureDocumentDirs();
      const dm = ensureDocumentModule(cms);
      const pkg = dm.packages.find(p => p.id === payload.packageId);
      if(!pkg) throw new Error('Package not found');
      const templateIds = Array.isArray(pkg.template_ids_json) ? pkg.template_ids_json : [];
      const docs = templateIds.map(tid => generateDocxFromTemplate(cms, tid, payload.submissionId, payload.test ? testData() : {}));
      const zipEntries = [];
      docs.forEach(d => {
        const docxRel = decodeURIComponent(d.docx_path.replace(/^\/documents\//,''));
        const pdfRel = decodeURIComponent(d.pdf_path.replace(/^\/documents\//,''));
        zipEntries.push({name:path.basename(docxRel), data:fs.readFileSync(path.join(DOCUMENT_DIR, docxRel)), method:8});
        zipEntries.push({name:path.basename(pdfRel), data:fs.readFileSync(path.join(DOCUMENT_DIR, pdfRel)), method:8});
      });
      const log = {package_id:pkg.id, submission_id:payload.submissionId, generated_at:new Date().toISOString(), documents:docs.map(d=>d.id)};
      zipEntries.push({name:'package_generation_log.json', data:Buffer.from(JSON.stringify(log,null,2),'utf8'), method:8});
      const zipPath = path.join(DOC_PACKAGE_DIR, `${safeName(pkg.title)}-${Date.now()}.zip`);
      fs.writeFileSync(zipPath, buildZip(zipEntries));
      const rec = {id:'pg_'+crypto.randomBytes(6).toString('hex'), package_id:pkg.id, submission_id:payload.submissionId, zip_path:documentDownloadUrl(zipPath), generation_log_json:log, generated_by:'admin', created_at:new Date().toISOString()};
      dm.packageGenerations.unshift(rec);
      writeCms(cms);
      return json(res, 200, {ok:true, packageGeneration:rec});
    }

    if(req.method === 'POST' && url.pathname === '/api/admin/asset/upload') {
      const payload = await readBody(req);
      const src = saveDataUrl(payload.dataUrl || payload.imageDataUrl || payload.fileDataUrl || '');
      return json(res, 200, {ok:true, src});
    }
  }
  return json(res, 404, {ok:false, error:'API not found'});
}
async function router(req, res){
  ensureRuntime();
  const url=new URL(req.url,`http://${req.headers.host||'localhost'}`);
  try{url.pathname=decodeURIComponent(url.pathname).replace(/\/{2,}/g,'/');}catch{return apiError(res,400,'BAD_PATH','Invalid path');}
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','SAMEORIGIN');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  if(/^\/(?:runtime|src|docs)(?:\/|$)/i.test(url.pathname)||/^(?:\/\.env|\/package\.json|\/server\.js)/i.test(url.pathname))return send(res,404,'Not found','text/plain');
  if(req.method!=='GET'&&req.method!=='HEAD'&&url.pathname.startsWith('/api/')&&!url.pathname.startsWith('/api/1c/')){
    if(url.pathname!=='/api/admin/studio/video'&&!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))return apiError(res,415,'JSON_REQUIRED','Send application/json');
    const origin=req.headers.origin;
    if(origin){const own=(isSecureRequest(req)?'https':'http')+'://'+req.headers.host;
      if(origin!==own&&origin!==PUBLIC_BASE_URL)return apiError(res,403,'ORIGIN_REJECTED','Origin rejected');}
  }
  const privateCms=readCms(),currentUser=userFromRequest(req,privateCms),permissions=Access.permissions(currentUser);
  const preview=url.searchParams.get('preview')==='draft'&&permissions.fullCms;
  const accessCms=preview?(readAccountDraft(currentUser)||privateCms):privateCms;
  if(!url.pathname.startsWith('/api/')&&!Enterprise.pageAllowed(accessCms,url.pathname,currentUser,{preview}))return send(res,404,'<!doctype html><meta charset="utf-8"><h1>404</h1><a href="/">KÄMIRAN</a>');
  const resourcePolicy=Enterprise.fileAccess(privateCms,currentUser,url.pathname);
  if(resourcePolicy.protected){
    res.setHeader('Cache-Control','private, no-store');res.setHeader('Vary','Cookie');res.setHeader('X-Kamiran-Private','1');
    if(!resourcePolicy.allowed)return send(res,currentUser?403:401,'Access denied','text/plain; charset=utf-8');
  }
  if(url.pathname==='/materials'&&!Enterprise.canMaterials(currentUser)){
    if(!currentUser)return redirect(res,'/login?next=%2Fmaterials');return deniedPage(req,res);
  }
  if(/^\/tests?(?:\/|$)/.test(url.pathname)){
    res.setHeader('Cache-Control','private, no-store');res.setHeader('Vary','Cookie');res.setHeader('X-Robots-Tag','noindex');
    if(!currentUser)return redirect(res,'/login?next='+encodeURIComponent(url.pathname));
    if(!permissions.tests)return deniedPage(req,res);
  }
  if(/^\/admin(?:\/|$)/.test(url.pathname)){
    if(!currentUser)return redirect(res,'/login?next=%2Fadmin');
    if(currentUser.mustChangePassword||!currentUser.firstName||!currentUser.lastName)return redirect(res,'/dashboard?setup=1');
    if(!permissions.cms)return deniedPage(req,res);
  }
  const retired=['/online','/videos','/teaching'];
  if(retired.some(route=>url.pathname===route||url.pathname.startsWith(route+'/'))) return send(res,404,'<!doctype html><meta charset="utf-8"><title>404</title><div style="font-family:system-ui;padding:48px;max-width:760px;margin:auto"><h1>404</h1><p>This legacy section has been retired.</p><p><a href="/">KÄMIRAN</a></p></div>');
  if(url.pathname==='/sitemap.xml'){
    const base=`${req.headers['x-forwarded-proto']||'http'}://${req.headers.host||'localhost'}`; const routes=(privateCms.pages||[]).filter(p=>Enterprise.pageAllowed(privateCms,p.path,null)&&!['/materials','/tests'].includes(p.path)).map(p=>p.path); const cms=readCms(); (cms.courses||[]).filter(c=>c.enabled!==false).forEach(c=>routes.push('/courses/'+encodeURIComponent(c.id))); (cms.news||[]).filter(n=>n.enabled!==false).forEach(n=>routes.push('/news/'+encodeURIComponent(n.id))); const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+routes.map(r=>`<url><loc>${esc(base+r)}</loc></url>`).join('')+'</urlset>'; return send(res,200,xml,'application/xml; charset=utf-8');
  }
  try{
    if(url.pathname.startsWith('/api/')) return await handleApi(req,res,url);
    if(url.pathname.startsWith('/documents/')){if(serveDocumentFile(res,url.pathname))return;}
    const f=staticPath(url.pathname); if(f)return serveFile(res,f);
    if(url.pathname==='/health') return json(res,200,{ok:true,app:'kamiran-training-center-v71',version:'71.0.0',courses:readCms().courses.length,retiredRoutes:['/online','/videos','/teaching']});
    if(/^\/admin(?:\/|$)/.test(url.pathname)) return send(res,200,pageHtml('admin'),'text/html; charset=utf-8',{'Cache-Control':'private, no-store'});
    return send(res,200,pageHtml('site'));
  }catch(err){if(!err.statusCode||err.statusCode>=500)console.error(err);if(url.pathname.startsWith('/api/'))return json(res,err.statusCode||500,{ok:false,success:false,error:err.publicMessage||err.message||'Server error'});return send(res,500,'<h1>Server error</h1>');}
}
if(require.main===module){ensureRuntime();initializeAccounts();http.createServer(router).listen(PORT,()=>console.log(`KÄMIRAN Training Center v71: http://localhost:${PORT}`));}
module.exports = { router, readCms, writeCms, initializeAccounts, resolveGoogleAccount, hashPassword, verifyPassword };
