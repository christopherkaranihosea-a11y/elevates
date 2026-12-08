import { db, storage } from 'hatchable';
import crypto from 'node:crypto';
export const access='user';
export const methods=['GET','POST'];
const clean=(v,n)=>String(v||'').trim().slice(0,n);
export default async function(req,res){
 const uid=req.user.id;
 if(req.method==='GET'){
  const q=clean(req.query?.q,120),course=clean(req.query?.course,120),unit=clean(req.query?.unit,80);
  const r=await db.query(`SELECT s.id,s.user_id,s.uploader_name,s.course_name,s.course_code,s.unit_code,s.unit_title,s.resource_type,s.title,s.description,s.file_key,s.created_at,
   (SELECT COUNT(*)::int FROM member_follows f WHERE f.followed_user_id=s.user_id) AS follower_count,
   EXISTS(SELECT 1 FROM member_follows f WHERE f.follower_user_id=$1 AND f.followed_user_id=s.user_id) AS followed_by_me
   FROM student_resources s WHERE s.status='approved'
   AND ($2='' OR s.title ILIKE '%'||$2||'%' OR s.unit_code ILIKE '%'||$2||'%' OR s.unit_title ILIKE '%'||$2||'%' OR s.description ILIKE '%'||$2||'%')
   AND ($3='' OR s.course_code=$3 OR s.course_name=$3) AND ($4='' OR s.unit_code=$4)
   ORDER BY s.created_at DESC LIMIT 100`,[uid,q,course,unit]);
  const resources=await Promise.all(r.rows.map(async x=>({...x,file_url:await storage.url(x.file_key)})));
  return res.json({resources});
 }
 const b=req.body||{},files=Array.isArray(req.files)?req.files:Object.values(req.files||{}).flat();
 const f=files.find(x=>x.field==='file'||x.fieldname==='file');
 if(!f)return res.status(400).json({error:'Choose a PDF or academic photo. If the file picker shows a file but upload fails, try a smaller PDF (under 20 MB).'});
 const original=clean(f.originalName||f.originalname||f.filename||f.name,240).toLowerCase();
 let mime=String(f.contentType||f.mimetype||'').toLowerCase();
 if((!mime||mime==='application/octet-stream')&&original.endsWith('.pdf'))mime='application/pdf';
 if((!mime||mime==='application/octet-stream')&&/\.jpe?g$/.test(original))mime='image/jpeg';
 if((!mime||mime==='application/octet-stream')&&original.endsWith('.png'))mime='image/png';
 if((!mime||mime==='application/octet-stream')&&original.endsWith('.webp'))mime='image/webp';
 const imageTypes=new Set(['image/jpeg','image/png','image/webp']);
 const isImage=imageTypes.has(mime),isPdf=['application/pdf','application/x-pdf','application/acrobat','application/vnd.pdf'].includes(mime)||original.endsWith('.pdf');
 if(isPdf)mime='application/pdf';
 if(!isImage&&!isPdf)return res.status(415).json({error:'Use a PDF, JPG, PNG or WEBP file.'});
 const buffer=f.buffer||f.data;
 if(!buffer||!buffer.length)return res.status(400).json({error:'The selected file was empty or could not be read. Please choose it again.'});
 const limit=isPdf?20*1024*1024:8*1024*1024;
 if(buffer.length>limit)return res.status(413).json({error:isPdf?'PDF files must be 20 MB or smaller.':'Images must be 8 MB or smaller.'});
 if(isPdf&&buffer.length>=5&&Buffer.from(buffer).subarray(0,5).toString()!=='%PDF-')return res.status(415).json({error:'This file does not appear to be a valid PDF. Re-save or download it as a PDF and try again.'});
 const courseName=clean(b.course_name,140),courseCode=clean(b.course_code,80),unitCode=clean(b.unit_code,40).toUpperCase(),unitTitle=clean(b.unit_title,180),title=clean(b.title,180);
 if(!courseName||!unitTitle||!title)return res.status(400).json({error:'Course, unit title and resource title are required.'});
 const name=await db.query('SELECT display_name FROM member_profiles WHERE user_id=$1',[uid]);
 const ext=isPdf?'pdf':({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[mime];
 const key='student-resources/'+uid+'/'+crypto.randomUUID()+'.'+ext;
 await storage.put(key,buffer,mime);
 const r=await db.query(`INSERT INTO student_resources(user_id,uploader_name,course_name,course_code,unit_code,unit_title,resource_type,title,description,file_key,status,reviewed_at)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'approved',now()) RETURNING id,user_id,uploader_name,course_name,course_code,unit_code,unit_title,resource_type,title,description,created_at`,
 [uid,name.rows[0]?.display_name||'Student',courseName,courseCode,unitCode,unitTitle,isPdf?'pdf':'image',title,clean(b.description,1200),key]);
 const resource={...r.rows[0],file_url:await storage.url(key),follower_count:0,followed_by_me:false};
 return res.status(201).json({resource,message:'Your resource is now shared in the Student Hub. Other students can view and download it immediately.'});
}
