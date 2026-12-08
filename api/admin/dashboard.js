import { db, admin } from 'hatchable';
export const access = 'admin';
export const methods = ['GET'];
export default async function(req,res) {
 const owner = await admin.profile(req);
 if (!owner) return res.status(403).json({error:'Owner access only.'});
 if (owner.handle !== 'christopherkaranihosea') return res.status(403).json({error:'Owner access only.'});
 const [members,posts,events,tasks,students] = await Promise.all([
  db.query('SELECT COUNT(*)::int AS n FROM member_profiles'),
  db.query('SELECT COUNT(*)::int AS n FROM posts'),
  db.query('SELECT COUNT(*)::int AS n FROM conferences'),
  db.query('SELECT COUNT(*)::int AS n FROM company_tasks'),
  db.query("SELECT COUNT(*)::int AS n FROM member_profiles WHERE member_type='student'")
 ]);
 res.json({stats:{members:members.rows[0].n,posts:posts.rows[0].n,conferences:events.rows[0].n,tasks:tasks.rows[0].n,students:students.rows[0].n}});
}