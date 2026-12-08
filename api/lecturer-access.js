import { db } from 'hatchable';
export const access='user';
export const methods=['GET','POST'];
export default async function(req,res){
 const uid=req.user.id;
 if(req.method==='GET'){
  const r=await db.query('SELECT lecturer_verified,lecturer_request_status,lecturer_request_note FROM member_profiles WHERE user_id=$1',[uid]);
  return res.json({access:r.rows[0]||{lecturer_verified:false,lecturer_request_status:'none'}});
 }
 const note=String(req.body?.note||'').trim().slice(0,1000);
 await db.query("UPDATE member_profiles SET lecturer_request_status='pending',lecturer_request_note=$1 WHERE user_id=$2 AND lecturer_verified=false",[note,uid]);
 return res.json({message:'Lecturer access request submitted. Elevate administration will review it.',status:'pending'});
}
