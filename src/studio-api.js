'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto'),A=require('./access-control'),E=require('./enterprise');
const uuid=/^[a-f0-9-]{36}$/;
function create({ROOT,readCms,readBody,json,apiError,userFromRequest}){
 const dir=path.join(ROOT,'runtime','studio_files');
 function meta(id){try{return JSON.parse(fs.readFileSync(path.join(dir,id+'.json'),'utf8'));}catch{return null;}}
 function allowed(cms,user,id){
  if(A.permissions(user).fullCms)return true;
  return(cms.sections||[]).some(s=>{
   const p=(cms.pages||[]).find(p=>p.id===s.page);
   return p&&E.audienceOK(p,user)&&E.audienceOK(s,user)&&
    (s.page!=='materials'||E.canMaterials(user))&&(s.page!=='tests'||A.permissions(user).tests)&&
    [...(s.attachments||[]),...(s.videos||[])].some(a=>a.id===id);
  });
 }
 return async function(req,res,url){
  const p=url.pathname;if(!p.startsWith('/api/admin/studio/')&&!p.startsWith('/api/studio/files/'))return false;
  const cms=readCms(),user=userFromRequest(req,cms),admin=A.permissions(user).fullCms;
  res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');
  if(p.startsWith('/api/admin/studio/')&&!admin){apiError(res,user?403:401,'ACCESS_DENIED','Administrator access required');return true;}
  if(p==='/api/admin/studio/files'&&req.method==='GET'){
   const list=fs.existsSync(dir)?fs.readdirSync(dir).filter(n=>n.endsWith('.json')).map(n=>meta(n.slice(0,-5))).filter(Boolean):[];
   json(res,200,{ok:true,files:list.sort((a,b)=>b.createdAt.localeCompare(a.createdAt))});return true;
  }
  if(p==='/api/admin/studio/video'&&req.method==='POST'){
   const limit=100*1024*1024;
   let filename;try{filename=decodeURIComponent(String(req.headers['x-filename']||'video.mp4'));}catch{filename='video.mp4';}
   const name=filename.replace(/[\x00-\x1f\x7f\\/]/g,'_').slice(0,180),ext=path.extname(name).toLowerCase();
   if(!['.mp4','.webm'].includes(ext)){req.resume();apiError(res,400,'FILE_TYPE','Use MP4 or WebM video');return true;}
   if(Number(req.headers['content-length']||0)>limit){req.resume();apiError(res,413,'FILE_TOO_LARGE','Video exceeds 100 MiB');return true;}
   fs.mkdirSync(dir,{recursive:true});const id=crypto.randomUUID(),temp=path.join(dir,id+'.upload'),hash=crypto.createHash('sha256');let size=0,head=Buffer.alloc(0),fd;
   try{
    fd=await fs.promises.open(temp,'wx');
    for await(const chunk of req){size+=chunk.length;if(size>limit)throw Object.assign(new Error('Video exceeds 100 MiB'),{statusCode:413});if(head.length<4096)head=Buffer.concat([head,chunk.subarray(0,4096-head.length)]);hash.update(chunk);let at=0;while(at<chunk.length){const wrote=await fd.write(chunk,at,chunk.length-at);if(!wrote.bytesWritten)throw new Error("Unable to write video");at+=wrote.bytesWritten;}}
    await fd.close();fd=null;
    const valid=ext==='.mp4'?head.subarray(4,8).toString()==='ftyp':head.subarray(0,4).toString('hex')==='1a45dfa3';
    if(!valid||size<12)throw Object.assign(new Error('Invalid video container'),{statusCode:400});
    const f={id,name,extension:ext,size,kind:'video',mime:ext==='.mp4'?'video/mp4':'video/webm',createdAt:new Date().toISOString(),url:'/api/studio/files/'+id,sha256:hash.digest('hex')};
    fs.renameSync(temp,path.join(dir,id+'.bin'));fs.writeFileSync(path.join(dir,id+'.json'),JSON.stringify(f,null,2),{flag:'wx'});json(res,201,{ok:true,file:f});return true;
   }catch(error){if(fd)await fd.close().catch(()=>{});try{fs.unlinkSync(temp);}catch{}apiError(res,error.statusCode||400,'VIDEO_UPLOAD',error.message);return true;}
  }
  if(p==='/api/admin/studio/upload'&&req.method==='POST'){
   const data=await readBody(req,22_000_000),name=String(data.filename||'document').replace(/[\x00-\x1f\x7f\\/]/g,'_').slice(0,180),ext=path.extname(name).toLowerCase();
   const m=/^data:([^;,]*);base64,([A-Za-z0-9+/=\s]+)$/.exec(data.dataUrl||'');
   if(!m||!['.pdf','.docx','.xlsx','.pptx','.txt','.csv','.zip','.jpg','.jpeg','.png','.webp'].includes(ext)){apiError(res,400,'FILE_TYPE','Use PDF, DOCX, XLSX, PPTX, TXT, CSV, ZIP, JPG, PNG or WebP');return true;}
   const buf=Buffer.from(m[2],'base64');
   const valid=ext==='.pdf'?buf.subarray(0,5).toString()==='%PDF-':['.docx','.xlsx','.pptx','.zip'].includes(ext)?buf.subarray(0,2).toString()==='PK':ext==='.png'?buf.subarray(0,8).toString('hex')==='89504e470d0a1a0a':['.jpg','.jpeg'].includes(ext)?buf[0]===255&&buf[1]===216:ext==='.webp'?buf.subarray(0,4).toString()==='RIFF'&&buf.subarray(8,12).toString()==='WEBP':!buf.includes(0);
   if(!valid||!buf.length||buf.length>15*1024*1024){apiError(res,400,'INVALID_FILE','Invalid file or size over 15 MB');return true;}
   const id=crypto.randomUUID(),f={id,name,extension:ext,size:buf.length,createdAt:new Date().toISOString(),url:'/api/studio/files/'+id,sha256:crypto.createHash('sha256').update(buf).digest('hex')};
   fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,id+'.bin'),buf,{flag:'wx'});fs.writeFileSync(path.join(dir,id+'.json'),JSON.stringify(f,null,2),{flag:'wx'});json(res,201,{ok:true,file:f});return true;
  }
  if(p.startsWith('/api/studio/files/')&&['GET','HEAD'].includes(req.method)){
   const id=p.slice('/api/studio/files/'.length),f=uuid.test(id)?meta(id):null;
   if(!f||!allowed(cms,user,id)||!fs.existsSync(path.join(dir,id+'.bin'))){apiError(res,404,'NOT_FOUND','File not found');return true;}
   const inline=f.kind==='video'&&url.searchParams.get('inline')==='1';
   res.setHeader('Content-Type',inline?f.mime:'application/octet-stream');res.setHeader('Content-Disposition',(inline?'inline':'attachment')+"; filename=\"document"+f.extension+"\"; filename*=UTF-8''"+encodeURIComponent(f.name).replace(/'/g,'%27'));res.setHeader('X-Robots-Tag','noindex, noarchive');
   let start=0,end=f.size-1;res.statusCode=200;
   if(inline){res.setHeader('Accept-Ranges','bytes');if(req.headers.range){const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);let valid=!!m&&(m[1]!==''||m[2]!=='');if(valid){if(m[1]===''){const suffix=Number(m[2]);valid=suffix>0;start=Math.max(0,f.size-suffix);}else{start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),end):end;}valid=valid&&Number.isSafeInteger(start)&&start<=end&&start<f.size;}
     if(!valid){res.statusCode=416;res.setHeader('Content-Range','bytes */'+f.size);res.end();return true;}res.statusCode=206;res.setHeader('Content-Range',`bytes ${start}-${end}/${f.size}`);}}
   res.setHeader('Content-Length',end-start+1);if(req.method==='HEAD')res.end();else{const stream=fs.createReadStream(path.join(dir,id+'.bin'),{start,end});stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);}return true;
  }
  apiError(res,404,'NOT_FOUND','Unknown studio endpoint');return true;
 };
}
module.exports={create};
