import { db } from 'hatchable';
export const access='user';
export const methods=['POST'];
export default async function(req,res){
 const id=Number((req.body||{}).post_id); if(!Number.isInteger(id)||id<1) return res.status(400).json({error:'Invalid post.'});
 const found=await db.query('SELECT id,user_id FROM posts WHERE id=$1',[id]); if(!found.rows.length) return res.status(404).json({error:'Post not found.'});
 const existing=await db.query('SELECT post_id FROM post_likes WHERE post_id=$1 AND user_id=$2',[id,req.user.id]);
 if(existing.rows.length) await db.query('DELETE FROM post_likes WHERE post_id=$1 AND user_id=$2',[id,req.user.id]);
 else {await db.query('INSERT INTO post_likes(post_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[id,req.user.id]);if(found.rows[0].user_id!==req.user.id){const actor=await db.query('SELECT display_name FROM member_profiles WHERE user_id=$1',[req.user.id]);await db.query("SELECT elevate_add_notifications(ARRAY[$1]::text[],$2,'like','Someone liked your post',$3,'community',$4)",[found.rows[0].user_id,req.user.id,(actor.rows[0]?.display_name||'A member')+' liked your post.','post:'+id+':like:'+req.user.id]);}}
 const count=await db.query('SELECT COUNT(*)::int AS like_count FROM post_likes WHERE post_id=$1',[id]);
 res.json({liked:!existing.rows.length,like_count:count.rows[0].like_count});
}