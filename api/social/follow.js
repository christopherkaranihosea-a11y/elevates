import { db } from 'hatchable';
export const access='user';
export const methods=['GET','POST'];
const clean=(v,n=100)=>String(v||'').trim().slice(0,n);
export default async function(req,res){
 const uid=req.user.id;
 if(req.method==='GET'){
  const q=clean(req.query?.q,100),target=clean(req.query?.user_id,160);
  if(target){
   const r=await db.query(`SELECT p.user_id,p.display_name,p.account_code,p.university,p.course,p.study_year,
    (SELECT COUNT(*)::int FROM member_follows f WHERE f.followed_user_id=p.user_id) AS follower_count,
    (SELECT COUNT(*)::int FROM member_follows f WHERE f.follower_user_id=p.user_id) AS following_count,
    EXISTS(SELECT 1 FROM member_follows f WHERE f.follower_user_id=$1 AND f.followed_user_id=p.user_id) AS followed_by_me
    FROM member_profiles p WHERE p.user_id=$2`,[uid,target]);
   if(!r.rows.length)return res.status(404).json({error:'Member profile not found.'});
   return res.json({profile:r.rows[0]});
  }
  const r=await db.query(`SELECT p.user_id,p.display_name,p.account_code,p.university,p.course,
   (SELECT COUNT(*)::int FROM member_follows f WHERE f.followed_user_id=p.user_id) AS follower_count,
   EXISTS(SELECT 1 FROM member_follows f WHERE f.follower_user_id=$1 AND f.followed_user_id=p.user_id) AS followed_by_me
   FROM member_profiles p WHERE p.user_id<>$1 AND ($2='' OR p.display_name ILIKE '%'||$2||'%' OR p.account_code ILIKE '%'||$2||'%')
   ORDER BY follower_count DESC,p.display_name LIMIT 30`,[uid,q]);
  return res.json({members:r.rows});
 }
 const b=req.body||{},target=clean(b.user_id,160);
 if(!target||target===uid)return res.status(400).json({error:'Choose another member to follow.'});
 const exists=await db.query('SELECT user_id,display_name FROM member_profiles WHERE user_id=$1',[target]);
 if(!exists.rows.length)return res.status(404).json({error:'Member not found.'});
 const already=await db.query('SELECT 1 FROM member_follows WHERE follower_user_id=$1 AND followed_user_id=$2',[uid,target]);
 if(already.rows.length){
  await db.query('DELETE FROM member_follows WHERE follower_user_id=$1 AND followed_user_id=$2',[uid,target]);
  return res.json({following:false,message:'You have unfollowed this member.'});
 }
 await db.query('INSERT INTO member_follows(follower_user_id,followed_user_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[uid,target]);
 const actor=await db.query('SELECT display_name FROM member_profiles WHERE user_id=$1',[uid]);
 await db.query('SELECT elevate_add_notifications(ARRAY[$1]::TEXT[],$2,$3,$4,$5,$6,$7)',[target,uid,'new_follower','You have a new follower',(actor.rows[0]?.display_name||'A member')+' started following you.','community','follow:'+uid]);
 const count=await db.query('SELECT COUNT(*)::int AS n FROM member_follows WHERE followed_user_id=$1',[target]);
 return res.json({following:true,follower_count:count.rows[0].n,message:'You are now following '+exists.rows[0].display_name+'.'});
}
