import { db, admin } from 'hatchable';
export const access='admin';
export const methods=['GET','POST'];
export default async function(req,res){
 const owner=await admin.profile(req);
 if(!owner||owner.handle!=='christopherkaranihosea')return res.status(403).json({error:'Owner access only.'});
 if(req.method==='GET'){
  const r=await db.query("SELECT user_id,display_name,university,course,lecturer_request_note,lecturer_request_status,lecturer_verified FROM member_profiles WHERE lecturer_request_status='pending' OR lecturer_verified=true ORDER BY lecturer_verified,display_name LIMIT 200");
  return res.json({members:r.rows});
 }
 const uid=String(req.body?.user_id||'').trim(),approve=req.body?.approve===true;
 if(!uid)return res.status(400).json({error:'Choose a member.'});
 await db.query("UPDATE member_profiles SET lecturer_verified=$1,lecturer_request_status=$2 WHERE user_id=$3",[approve,approve?'approved':'rejected',uid]);
 return res.json({message:approve?'Lecturer access approved.':'Lecturer request rejected.'});
}
