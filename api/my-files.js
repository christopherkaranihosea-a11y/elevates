import { db, storage } from 'hatchable';
import crypto from 'node:crypto';
export const access='user';
export const methods=['GET','POST'];
const clean=(v,n=300)=>String(v||'').trim().slice(0,n);
export default async function(req,res){
 const uid=req.user.id;
 if(req.method==='GET'){
  const r=await db.query('SELECT id,file_type,title,description,original_name,file_key,content_json,source_attempt_id,created_at FROM student_files WHERE user_id=$1 ORDER BY created_at DESC LIMIT 300',[uid]);
  const files=await Promise.all(r.rows.map(async f=>({...f,file_url:f.file_key?await storage.url(f.file_key):null})));
  return res.json({files,count:files.length});
 }
 const b=req.body||{},files=Array.isArray(req.files)?req.files:Object.values(req.files||{}).flat(),f=files.find(x=>x.field==='file'||x.fieldname==='file');
 if(f){
  const name=clean(f.originalName||f.originalname||f.filename||f.name,220),mime=String(f.contentType||f.mimetype||'application/octet-stream').toLowerCase(),buf=f.buffer||f.data;
  if(!buf?.length)return res.status(400).json({error:'The selected file is empty.'});
  const allowed=new Set(['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation','text/plain','image/jpeg','image/png','image/webp']);
  const ext=name.toLowerCase().split('.').pop(),pdf=ext==='pdf'||mime==='application/pdf';
  if(!allowed.has(mime)&&!['pdf','doc','docx','xls','xlsx','ppt','pptx','txt'].includes(ext))return res.status(415).json({error:'Upload PDF, Word, Excel, PowerPoint, text or image files.'});
  if(buf.length>25*1024*1024)return res.status(413).json({error:'Files must be 25 MB or smaller.'});
  const key='my-files/'+uid+'/'+crypto.randomUUID()+'.'+(ext||'bin');
  await storage.put(key,buf,mime);
  const title=clean(b.title||name,220),type=clean(b.file_type||'document',30);
  const r=await db.query('INSERT INTO student_files(user_id,file_type,title,description,original_name,file_key) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,file_type,title,description,original_name,created_at',[uid,type,title,clean(b.description,1000),name,key]);
  return res.status(201).json({file:{...r.rows[0],file_url:await storage.url(key)},message:'Your file has been saved in My Files.'});
 }
 const title=clean(b.title,220),content=b.content_json;
 if(!title||!content)return res.status(400).json({error:'A title and saved content are required.'});
 const r=await db.query('INSERT INTO student_files(user_id,file_type,title,description,content_json) VALUES($1,$2,$3,$4,$5::jsonb) RETURNING id,file_type,title,description,content_json,created_at',[uid,clean(b.file_type||'note',30),title,clean(b.description,1000),JSON.stringify(content)]);
 return res.status(201).json({file:r.rows[0],message:'Your item has been saved in My Files.'});
}