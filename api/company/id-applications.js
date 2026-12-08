import {db,storage} from 'hatchable';
export const access='user';
export const methods=['GET','POST'];
async function isAdmin(id){const r=await db.query('SELECT 1 FROM company_admins WHERE user_id=$1',[id]);return !!r.rows.length;}
export default async function(req,res){
 const me=req.user.id;
 if(!await isAdmin(me))return res.status(403).json({error:'Only authorised Company Desk administrators can manage ID applications.'});
 if(req.method==='GET'){
  const r=await db.query('SELECT id,application_ref,full_name,date_of_birth,gender,country,county,location,sub_location,status,company_id,photo_key,created_at FROM company_id_applications ORDER BY created_at DESC LIMIT 500');
  const applications=await Promise.all(r.rows.map(async x=>{let photo_url='';if(x.photo_key){try{photo_url=await storage.url(x.photo_key);}catch(e){console.error('[company-id-applications] photo URL error',e?.message||'unknown');}}return {id:x.id,application_ref:x.application_ref,full_name:x.full_name,date_of_birth:x.date_of_birth,gender:x.gender,country:x.country,county:x.county,location:x.location,sub_location:x.sub_location,status:x.status,company_id:x.company_id,photo_url,created_at:x.created_at};}));
  return res.json({applications});
 }
 const id=Number(req.body?.id),action=String(req.body?.action||'');
 if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Select a valid application.'});
 if(!['approve','reject'].includes(action))return res.status(400).json({error:'Choose approve or reject.'});
 const next=action==='approve'?'approved':'rejected';
 const r=await db.query("UPDATE company_id_applications SET status=$1,reviewed_by=$2,reviewed_at=now() WHERE id=$3 AND status='pending' RETURNING company_id,full_name,id",[next,me,id]);
 if(!r.rows.length)return res.status(409).json({error:'This application has already been reviewed or could not be found.'});
 await db.query("UPDATE company_id_registry SET status=$1,source_record_id=$2 WHERE company_id=$3", [next==='approved'?'active':'void',id,r.rows[0].company_id]);
 return res.json({message:action==='approve'?'Application approved. The pre-generated Elevate ID is now available for download.':'Application rejected. Its generated ID has been voided and cannot be reused.',company_id:r.rows[0].company_id});
}