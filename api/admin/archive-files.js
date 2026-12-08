import { storage, db, admin } from 'hatchable';
export const access='admin';
export const methods=['GET','POST'];
const PREFIXES=['post-images/','student-resources/','post-videos/','post-media/','videos/'];
async function listAll(){
 const all=[];
 for(const prefix of PREFIXES){
  let cursor=null, pages=0;
  do{
   const r=await storage.list(prefix,{cursor,limit:100,include_metadata:false});
   for(const f of (r.items||[])) all.push({key:f.key,size:Number(f.size||0),content_type:f.content_type||'application/octet-stream',last_modified:f.last_modified||null,url:f.url||null});
   cursor=r.next_cursor||null;
   pages++;
  }while(cursor&&pages<10);
 }
 return all.sort((a,b)=>String(b.last_modified||'').localeCompare(String(a.last_modified||'')));
}
export default async function(req,res){
 if(!(await admin.check(req))) return res.status(403).json({error:'Owner/admin access required.'});
 if(req.method==='GET'){
  const files=await listAll();
  const total_bytes=files.reduce((n,f)=>n+f.size,0);
  return res.json({files,total_files:files.length,total_bytes,cutoff_days:90,excluded_prefixes:['company-id-applications/','private/','member-records/'],notice:'Only post media and student-resource files are listed. Identity application photos and other sensitive records are excluded.'});
 }
 const body=req.body||{};
 if(body.action!=='delete_archived'||body.confirmed!==true||body.backup_verified!==true) return res.status(400).json({error:'A verified archive download and explicit confirmation are required.'});
 const keys=Array.isArray(body.keys)?[...new Set(body.keys)].slice(0,50):[];
 if(!keys.length) return res.status(400).json({error:'Select at least one archived file.'});
 const allowed=k=>typeof k==='string'&&PREFIXES.some(prefix=>k.startsWith(prefix))&&!k.includes('..');
 const removed=[],failed=[];
 for(const key of keys){
  if(!allowed(key)){failed.push({key,error:'File category is not eligible for archive deletion.'});continue;}
  try{
   await storage.del(key);
   if(key.startsWith('student-resources/')) await db.query("UPDATE student_resources SET status='archived' WHERE file_key=$1",[key]);
   if(key.startsWith('post-images/')) await db.query('UPDATE posts SET image_key=NULL WHERE image_key=$1',[key]);
   if(key.startsWith('post-videos/')||key.startsWith('post-media/')||key.startsWith('videos/')) await db.query('UPDATE posts SET video_key=NULL WHERE video_key=$1',[key]);
   await db.query('INSERT INTO resource_archive_log (storage_key,action,bytes,actor,created_at) VALUES ($1,$2,$3,$4,now())',[key,'deleted_after_verified_download',0,req.member?.id||'admin']);
   removed.push(key);
  }catch(e){failed.push({key,error:String(e?.message||e).slice(0,180)});}
 }
 return res.json({removed,failed,removed_count:removed.length,failed_count:failed.length,preserved:'Posts, student records, member accounts and exam results remain. Archived student resources are hidden from the active library; post text remains but archived media is removed.'});
}