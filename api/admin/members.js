import { db, admin } from 'hatchable';
export const access = 'admin';
export const methods = ['GET'];
export default async function(req,res) {
 const owner = await admin.profile(req);
 if (!owner || owner.handle !== 'christopherkaranihosea') {
  return res.status(403).send('Owner access only.');
 }
 const r = await db.query('SELECT user_id,display_name,account_code,balance,member_type,university,course,study_year,student_verified,created_at FROM member_profiles ORDER BY created_at DESC LIMIT 300');
 res.json({members:r.rows});
}