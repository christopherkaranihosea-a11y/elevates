import { db, storage } from 'hatchable';
export const access='user';
export const methods=['GET','POST'];
export default async function(req,res) {
 const uid=req.user.id;
 const me=await db.query('SELECT display_name FROM member_profiles WHERE user_id=$1',[uid]);
 const name=me.rows[0]?.display_name||req.user.name||'Member';
 if(req.method==='POST') {
  const b=req.body||{},body=String(b.body||'').trim(),imageKey=String(b.image_key||''),videoKey=String(b.video_key||'');
  if((!body&&!imageKey&&!videoKey)||body.length>5000)return res.status(400).json({error:'Add text, a photo or a video to your post.'});
  if(imageKey&&!imageKey.startsWith('post-images/'+uid+'/'))return res.status(400).json({error:'That photo upload does not belong to your account.'});
  if(videoKey&&!videoKey.startsWith('post-videos/'+uid+'/'))return res.status(400).json({error:'That video upload does not belong to your account.'});
  const r=await db.query('INSERT INTO posts(user_id,author_name,body,image_key,video_key) VALUES($1,$2,$3,$4,$5) RETURNING id,created_at',[uid,name,body,imageKey||null,videoKey||null]);
  return res.status(201).json({post:r.rows[0]});
 }
 const r=await db.query("SELECT p.id,p.user_id,p.author_name,p.body,p.image_key,p.video_key,p.created_at,COUNT(DISTINCT l.user_id)::int AS like_count,COUNT(DISTINCT c.id)::int AS comment_count,COALESCE(BOOL_OR(l.user_id=$1),false) AS liked_by_me,COALESCE(json_agg(json_build_object('id',c.id,'author_name',c.author_name,'body',c.body,'created_at',c.created_at)) FILTER (WHERE c.id IS NOT NULL),'[]') AS comments FROM posts p LEFT JOIN post_likes l ON l.post_id=p.id LEFT JOIN comments c ON c.post_id=p.id GROUP BY p.id ORDER BY p.created_at DESC LIMIT 60",[uid]);
 const posts=await Promise.all(r.rows.map(async p=>({...p,image_url:p.image_key?await storage.url(p.image_key):null,video_url:null})));
 res.json({posts});
}