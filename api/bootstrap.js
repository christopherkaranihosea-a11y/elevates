import { db } from 'hatchable';
export const access = 'user';
export const methods = ['GET','POST'];
export default async function(req,res) {
 const u=req.user;
 const old=await db.query('SELECT user_id FROM member_profiles WHERE user_id=$1',[u.id]);
 if(!old.rows.length) {
  const code='OC-'+crypto.randomUUID().replace(/-/g,'').slice(0,10).toUpperCase();
  await db.query('INSERT INTO member_profiles(user_id,display_name,account_code) VALUES($1,$2,$3)',[u.id,String(u.name||u.email.split('@')[0]).slice(0,80),code]);
 }
 if(req.method==='POST') {
  const b=req.body||{};
  const name=String(b.display_name||'').trim().slice(0,80);
  const type=b.member_type==='student'?'student':'general';
  await db.query('UPDATE member_profiles SET display_name=COALESCE(NULLIF($1,\'\'),display_name),member_type=$2,university=$3,course=$4,study_year=$5 WHERE user_id=$6',[name,type,String(b.university||'').trim().slice(0,160),String(b.course||'').trim().slice(0,160),String(b.study_year||'').trim().slice(0,40),u.id]);
 }
 const r=await db.query('SELECT display_name,account_code,balance,created_at,member_type,university,course,study_year,student_verified FROM member_profiles WHERE user_id=$1',[u.id]);
 res.json({profile:r.rows[0],user:{email:u.email,name:u.name||r.rows[0].display_name}});
}