import { db, admin } from 'hatchable';
import { storage } from 'hatchable';
export const access='admin';
export const methods=['GET','POST'];
export default async function(req,res){
 const owner=await admin.profile(req);
 if(!owner||owner.handle!=='christopherkaranihosea')return res.status(403).json({error:'Owner access only.'});
 if(req.method==='GET'){
  const r=await db.query("SELECT id,uploader_name,course_name,course_code,unit_code,unit_title,resource_type,title,description,file_key,created_at FROM student_resources WHERE status='pending' ORDER BY created_at ASC LIMIT 100");
  const resources=await Promise.all(r.rows.map(async x=>({...x,file_url:await storage.url(x.file_key)})));
  return res.json({resources});
 }
 const b=req.body||{},id=Number(b.id),action=String(b.action||'');
 if(!Number.isSafeInteger(id)||id<1||!['approve','reject'].includes(action))return res.status(400).json({error:'Choose a resource and a valid review action.'});
 const status=action==='approve'?'approved':'rejected';
 const r=await db.query("UPDATE student_resources SET status=$1,reviewed_at=now(),reviewed_by=$2 WHERE id=$3 AND status='pending' RETURNING id,status,title",[status,req.member.id,id]);
 if(!r.rows.length)return res.status(404).json({error:'Pending resource not found.'});
 if(action==='approve'){const owner=await db.query('SELECT user_id FROM student_resources WHERE id=$1',[id]);await db.query("SELECT elevate_add_notifications(ARRAY[$1]::text[],$2,'resource','Your resource was approved',$3,'students',$4)",[owner.rows[0]?.user_id||'',req.member.id,r.rows[0].title+' has been approved and is now available in the academic library.','resource:'+id]);}
 return res.json({resource:r.rows[0],message:action==='approve'?'Resource approved and published.':'Resource rejected.'});
}
