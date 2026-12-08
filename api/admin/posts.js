import { db, admin } from 'hatchable';
export const access = 'admin';
export const methods = ['GET','DELETE'];
export default async function(req,res) {
 const owner = await admin.profile(req);
 if (!owner || owner.handle !== 'christopherkaranihosea') return res.status(403).send('Owner access only.');
 if (req.method === 'DELETE') {
  const id = Number((req.body||{}).id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({error:'Invalid post.'});
  await db.query('DELETE FROM posts WHERE id=$1',[id]);
  return res.json({deleted:true});
 }
 const r = await db.query('SELECT id,user_id,author_name,body,created_at FROM posts ORDER BY created_at DESC LIMIT 100');
 res.json({posts:r.rows});
}