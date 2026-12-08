import { db } from 'hatchable';
export const access='user'; export const methods=['POST'];
export default async function(req,res){
 const id=Number((req.body||{}).post_id), body=String((req.body||{}).body||'').trim();
 if(!Number.isInteger(id)||id<1||!body||body.length>1500) return res.status(400).json({error:'A valid post and comment (up to 1,500 characters) are required.'});
 const p=await db.query('SELECT id,user_id FROM posts WHERE id=$1',[id]); if(!p.rows.length)return res.status(404).json({error:'Post not found.'});
 const n=await db.query('SELECT display_name FROM member_profiles WHERE user_id=$1',[req.user.id]);
 const r=await db.query('INSERT INTO comments(post_id,user_id,author_name,body) VALUES($1,$2,$3,$4) RETURNING id,author_name,body,created_at',[id,req.user.id,n.rows[0]?.display_name||'Member',body]);
 if(p.rows[0].user_id!==req.user.id)await db.query("SELECT elevate_add_notifications(ARRAY[$1]::text[],$2,'comment','New comment on your post',$3,'community',$4)",[p.rows[0].user_id,req.user.id,(n.rows[0]?.display_name||'A member')+' commented on your post.','post:'+id+':comment:'+r.rows[0].id]);
 res.status(201).json({comment:r.rows[0]});
}