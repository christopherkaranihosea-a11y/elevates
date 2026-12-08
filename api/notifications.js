import { db } from 'hatchable';
export const access='user';
export const methods=['GET','POST'];
export default async function(req,res){
 const uid=req.user.id;
 if(req.method==='GET'){
  const [rows,count]=await Promise.all([
   db.query('SELECT id,notification_type,title,body,link,created_at,read_at FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 60',[uid]),
   db.query('SELECT COUNT(*)::int AS unread_count FROM notifications WHERE user_id=$1 AND read_at IS NULL',[uid])
  ]);
  return res.json({notifications:rows.rows,unread_count:count.rows[0]?.unread_count||0});
 }
 const b=req.body||{};
 if(b.action==='mark_all_read'){
  await db.query('UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL',[uid]);
  return res.json({updated:true});
 }
 const id=Number(b.id);
 if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Choose a valid notification.'});
 await db.query('UPDATE notifications SET read_at=now() WHERE id=$1 AND user_id=$2 AND read_at IS NULL',[id,uid]);
 return res.json({updated:true});
}
