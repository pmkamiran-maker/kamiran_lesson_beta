'use strict';
// All privileges are read from persisted users, never from request bodies or cookies.
const ROLES = Object.freeze(['guest','user','student','manager','teacher','moderator','admin','superadmin']);
const TEST_ROLES = new Set(['teacher','moderator','admin','superadmin']);
const CMS_ROLES = new Set(['manager','moderator','admin','superadmin']);
const FULL_CMS_ROLES = new Set(['admin','superadmin']);
const CONTENT_KEYS = Object.freeze(['courses','materials','tests','news','mediaLibrary']);
function active(user) { return Boolean(user && user.enabled !== false && !['blocked','disabled','suspended'].includes(user.accountStatus)); }
function ready(user) { return active(user) && !user.mustChangePassword && Boolean(user.firstName && user.lastName); }
function permissions(user) {
  const role = active(user) ? user.role : 'guest';
  const ok = ready(user);
  return {tests:ok && TEST_ROLES.has(role), cms:ok && CMS_ROLES.has(role),
    users:ok && FULL_CMS_ROLES.has(role), fullCms:ok && FULL_CMS_ROLES.has(role),
    content:ok && (FULL_CMS_ROLES.has(role) || role === 'moderator'),
    requests:ok && (FULL_CMS_ROLES.has(role) || role === 'manager')};
}
function adminTabs(user) {
  const p=permissions(user);
  if(p.fullCms) return ['overview','builder','pages','contentLibrary','navigation','media','courses','materials','tests','news','certificates','requests','tenderRequests','constructionRequests','programmeAccess','users','documents','settings','audit'];
  if(p.content) return ['overview','media','courses','materials','tests','news'];
  if(p.requests) return ['requests','tenderRequests','constructionRequests'];
  return [];
}
function afterLogin(user) {
  if(user.mustChangePassword || !user.firstName || !user.lastName) return '/dashboard?setup=1';
  return permissions(user).cms ? '/admin' : permissions(user).tests ? '/tests' : '/dashboard';
}
function cleanName(value) { return String(value || '').normalize('NFC').trim().replace(/\s+/gu,' '); }
function nameError(firstName,lastName) {
  if(!cleanName(firstName)) return 'FIRST_NAME_REQUIRED';
  if(!cleanName(lastName)) return 'LAST_NAME_REQUIRED';
  if([firstName,lastName].some(x=>cleanName(x).length>100 || /[<>\x00-\x1f\x7f]/u.test(String(x)))) return 'NAME_INVALID';
  return '';
}
function validateGoogleProfile(profile) {
  if(!profile || !profile.sub || typeof profile.sub !== 'string' || profile.sub.length>255) throw Object.assign(new Error('Google identity is missing'),{code:'GOOGLE_IDENTITY_INVALID'});
  if(profile.email_verified !== true || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email||'')) throw Object.assign(new Error('Google email is not verified'),{code:'GOOGLE_EMAIL_UNVERIFIED'});
  return {googleSub:profile.sub,email:profile.email.trim().toLowerCase(),firstName:cleanName(profile.given_name),lastName:cleanName(profile.family_name),name:cleanName(profile.name),picture:typeof profile.picture==='string'&&profile.picture.startsWith('https://')?profile.picture:''};
}
module.exports={ROLES,TEST_ROLES,CMS_ROLES,FULL_CMS_ROLES,CONTENT_KEYS,active,ready,permissions,adminTabs,afterLogin,cleanName,nameError,validateGoogleProfile};
