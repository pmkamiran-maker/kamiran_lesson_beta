'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto'),E=require('./enterprise'),A=require('./access-control');
const clean=(x,n=300)=>String(x??'').trim().slice(0,n),norm=x=>clean(x,300).normalize('NFKC').toLocaleLowerCase().replace(/\s+/gu,' ');
function safeCertificate(c){return {id:c.id,number:c.number||'',holderName:c.holderName||'',firstName:c.firstName||'',lastName:c.lastName||'',courseId:c.courseId||'',courseTitle:c.courseTitle||{},issueDate:c.issueDate||'',status:c.status||'valid',scanUrl:c.scanFile?'/api/certificates/assets/'+encodeURIComponent(c.scanFile):''};}
function create(ctx){
 const {ROOT,readCms,readBody,json,apiError,userFromRequest,withCmsWriteLock,auditAccount,publicUser,authLimit,serveFile}=ctx;
 const directory=path.join(ROOT,'runtime','certificate_scans');
 function forbidden(res,user){apiError(res,user?403:401,user?'ACCESS_DENIED':'AUTH_REQUIRED','Access denied');return true;}
 return async function handle(req,res,url){
  const p=url.pathname,cms=readCms(),user=userFromRequest(req,cms);
  if(req.method==='GET'&&p==='/api/materials'){
   if(!E.canMaterials(user)||!E.pageAllowed(cms,'/materials',user))return forbidden(res,user);
   json(res,200,{ok:true,materials:(cms.materials||[]).filter(m=>E.canMaterial(user,m))});return true;
  }
  if(req.method==='GET'&&p==='/api/my/programmes'){
   if(!user)return forbidden(res,user);
   json(res,200,{ok:true,access:user.programmeAccess||[],requests:(cms.siteRequests||[]).filter(r=>norm(r.email)===norm(user.email)).map(r=>({id:r.external_id,courseId:r.payload_json?.courseId||'',approval:r.trainingApproval||'pending',createdAt:r.created_at})),materials:E.canMaterials(user)});return true;
  }
  if(p==='/api/admin/programme-access/save'&&req.method==='POST'){
   if(!A.permissions(user).users)return forbidden(res,user);
   const payload=await readBody(req,100_000);
   if(!['approved','revoked','pending','rejected'].includes(payload.status))return apiError(res,400,'INVALID_STATUS','Invalid approval status'),true;
   const result=await withCmsWriteLock(async fresh=>{
    const target=(fresh.users||[]).find(u=>u.id===payload.userId),course=(fresh.courses||[]).find(c=>c.id===payload.courseId);
    if(!target||!course)throw Object.assign(new Error('User or programme not found'),{statusCode:404});
    if(user.role!=='superadmin'&&['admin','superadmin'].includes(target.role))throw Object.assign(new Error('Only the owner can manage administrators'),{statusCode:403});
    if(!['student','teacher','user'].includes(target.role))throw Object.assign(new Error('Programme assignment is intended for learners and teachers'),{statusCode:400});
    target.programmeAccess=target.programmeAccess||[];
    const record={courseId:course.id,status:payload.status,kind:target.role==='teacher'?'teacher':'student',approvedBy:user.id,updatedAt:E.now(),requestId:clean(payload.requestId)};
    const index=target.programmeAccess.findIndex(x=>x.courseId===record.courseId);if(index>=0)target.programmeAccess[index]=record;else target.programmeAccess.push(record);
    if(target.role==='user'&&payload.status==='approved')target.role='student';
    if(payload.requestId){const r=(fresh.siteRequests||[]).find(r=>r.external_id===payload.requestId);if(r){if(norm(r.email)!==norm(target.email))throw Object.assign(new Error('The enquiry email does not match this account'),{statusCode:400});if(r.payload_json?.courseId&&r.payload_json.courseId!==course.id)throw Object.assign(new Error('The enquiry programme does not match'),{statusCode:400});r.trainingApproval=payload.status;r.approvalUserId=target.id;r.approvedBy=user.id;}}
    auditAccount(fresh,user,'programme_access',target.email+' / '+course.id+' / '+payload.status);return publicUser(target);
   });json(res,200,{ok:true,user:result});return true;
  }
  if(p==='/api/business-requests'&&req.method==='POST'){
   if(!authLimit(req,res,'business-request'))return true;
   const payload=await readBody(req,100_000),department=clean(payload.department);
   if(!['tenders','construction'].includes(department))return apiError(res,400,'DEPARTMENT_REQUIRED','Choose a department'),true;
   if(!E.pageAllowed(cms,'/'+department,user)||!cms.sections.some(s=>s.type==='requestForm'&&s.department===department&&E.audienceOK(s,user)))return forbidden(res,user);
   if(!clean(payload.name)||!clean(payload.message)||!/^\S+@\S+\.\S+$/.test(clean(payload.email)))return apiError(res,400,'REQUIRED_FIELDS','Name, email and message are required'),true;
   const record={id:'B-'+crypto.randomBytes(6).toString('hex'),department,name:clean(payload.name),email:clean(payload.email).toLowerCase(),company:clean(payload.company),phone:clean(payload.phone,100),message:clean(payload.message,5000),userId:user?.id||'',createdAt:E.now(),status:'new'};
   // Business enquiries intentionally never enter the education/1C queue.
   await withCmsWriteLock(async fresh=>{fresh.businessRequests=fresh.businessRequests||[];fresh.businessRequests.unshift(record);});
   json(res,201,{ok:true,id:record.id,department});return true;
  }
  if(p==='/api/admin/business-requests'&&req.method==='GET'){
   if(!A.permissions(user).requests)return forbidden(res,user);
   json(res,200,{ok:true,requests:(cms.businessRequests||[]).filter(r=>!url.searchParams.get('department')||r.department===url.searchParams.get('department'))});return true;
  }
  if(p==='/api/admin/business-requests/status'&&req.method==='POST'){
   if(!A.permissions(user).requests)return forbidden(res,user);
   const payload=await readBody(req,100_000);if(!['new','in_work','done','rejected'].includes(payload.status))return apiError(res,400,'INVALID_STATUS','Invalid status'),true;
   const r=await withCmsWriteLock(async fresh=>{const row=(fresh.businessRequests||[]).find(x=>x.id===payload.id);if(!row)throw Object.assign(new Error('Request not found'),{statusCode:404});row.status=payload.status;row.updatedAt=E.now();auditAccount(fresh,user,'business_request_status',row.id+' / '+row.status);return row;});json(res,200,{ok:true,request:r});return true;
  }
  if(p==='/api/admin/certificates/upload'&&req.method==='POST'){
   if(!A.permissions(user).fullCms)return forbidden(res,user);
   const payload=await readBody(req,15_000_000),m=/^data:image\/(png|jpeg|webp);base64,([a-z0-9+/=\s]+)$/i.exec(payload.dataUrl||'');
   if(!m)return apiError(res,400,'IMAGE_REQUIRED','Use a PNG, JPEG or WebP scan'),true;
   const bytes=Buffer.from(m[2],'base64'),kind=m[1].toLowerCase();
   const valid=kind==='png'?bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')):kind==='jpeg'?bytes[0]===255&&bytes[1]===216:bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
   if(!valid||bytes.length>10_000_000)return apiError(res,400,'INVALID_IMAGE','Invalid image or file larger than 10 MB'),true;
   fs.mkdirSync(directory,{recursive:true});const file=crypto.randomUUID()+'.'+(kind==='jpeg'?'jpg':kind);fs.writeFileSync(path.join(directory,file),bytes);
   json(res,201,{ok:true,scanFile:file,previewUrl:'/api/certificates/assets/'+file});return true;
  }
  if(p.startsWith('/api/certificates/assets/')&&req.method==='GET'){
   const file=p.slice('/api/certificates/assets/'.length);
   if(!/^[a-f0-9-]{36}\.(png|jpg|webp)$/.test(file))return apiError(res,404,'NOT_FOUND','Scan not found'),true;
   const publicEntry=(cms.certificates||[]).some(c=>c.enabled!==false&&c.published===true&&c.publicConsent===true&&c.scanFile===file);
   if(!A.permissions(user).fullCms&&(!publicEntry||!E.pageAllowed(cms,'/certificates',user)))return apiError(res,404,'NOT_FOUND','Scan not found'),true;
   const f=path.join(directory,file);if(!fs.existsSync(f))return apiError(res,404,'NOT_FOUND','Scan not found'),true;
   res.setHeader('X-Robots-Tag','noindex, noarchive');serveFile(res,f);return true;
  }
  if(p==='/api/admin/certificates/save'&&req.method==='POST'){
   if(!A.permissions(user).fullCms)return forbidden(res,user);
   const payload=await readBody(req,200_000);
   const holder=clean(payload.holderName)||[clean(payload.firstName),clean(payload.lastName)].filter(Boolean).join(' ');
   if(holder.length<3)return apiError(res,400,'NAME_REQUIRED','Enter the holder full name'),true;
   if(payload.scanFile&&(!/^[a-f0-9-]{36}\.(png|jpg|webp)$/.test(payload.scanFile)||!fs.existsSync(path.join(directory,payload.scanFile))))return apiError(res,400,'SCAN_REQUIRED','Upload the scan first'),true;
   const result=await withCmsWriteLock(async fresh=>{fresh.certificates=fresh.certificates||[];const old=fresh.certificates.find(c=>c.id===payload.id),course=(fresh.courses||[]).find(c=>c.id===payload.courseId);
    if(payload.number&&fresh.certificates.some(c=>c.id!==payload.id&&norm(c.number)===norm(payload.number)))throw Object.assign(new Error('Certificate number already exists'),{statusCode:409});
    const record={...(old||{}),id:old?.id||crypto.randomUUID(),firstName:clean(payload.firstName),lastName:clean(payload.lastName),holderName:holder,number:clean(payload.number,100),courseId:course?.id||'',courseTitle:course?.title||{},issueDate:clean(payload.issueDate,10),status:['valid','expired','revoked','pending'].includes(payload.status)?payload.status:'valid',enabled:payload.enabled!==false,published:payload.published===true,publicConsent:payload.publicConsent===true,scanFile:clean(payload.scanFile||old?.scanFile,100),updatedAt:E.now()};
    if(record.published&&(!record.scanFile||!record.publicConsent))throw Object.assign(new Error('A public certificate needs a scan and publication consent'),{statusCode:400});
    if(old)Object.assign(old,record);else fresh.certificates.unshift(record);auditAccount(fresh,user,'certificate_save',record.id);return record;
   });json(res,200,{ok:true,certificate:result});return true;
  }
  if((p==='/api/certificates/verify'||p==='/api/certificates/search')&&req.method==='GET'){
   if(!E.pageAllowed(cms,'/certificates',user))return apiError(res,404,'NOT_FOUND','Not found'),true;
   if(!authLimit(req,res,'certificate-search'))return true;
   const q=norm(url.searchParams.get('q')||url.searchParams.get('name')||url.searchParams.get('number'));
   if(q.length<3)return apiError(res,400,'SEARCH_TOO_SHORT','Enter at least 3 characters'),true;
   const list=(cms.certificates||[]).filter(c=>c.enabled!==false&&c.published===true&&c.publicConsent===true).filter(c=>norm(c.number)===q||q.split(' ').every(token=>norm(c.holderName).includes(token))).slice(0,20).map(safeCertificate);
   json(res,200,{ok:true,found:list.length>0,certificate:list[0]||null,certificates:list});return true;
  }
  return false;
 };
}
module.exports={create};
