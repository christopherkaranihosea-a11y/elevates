import { db, admin } from 'hatchable';
export const access = 'admin';
export const methods = ['POST'];
export default async function(req,res) {
 const owner = await admin.profile(req);
 if (!owner || owner.handle !== 'christopherkaranihosea') return res.status(403).send('Owner access only.');
 const b=req.body||{},id=String(b.user_id||'');
 if (!id) return res.status(400).json({error:'Invalid member.'});
 if (typeof b.student_verified === 'boolean') {
  await db.query("UPDATE member_profiles SET student_verified=$1 WHERE user_id=$2 AND member_type='student'",[b.student_verified,id]);
 } else {
  const type=String(b.member_type||'');
  if (!['general','student'].includes(type)) return res.status(400).json({error:'Invalid member category.'});
  await db.query("UPDATE member_profiles SET member_type=$1,student_verified=CASE WHEN $1='general' THEN FALSE ELSE student_verified END WHERE user_id=$2",[type,id]);
 }
 res.json({updated:true});
}