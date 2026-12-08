import { db } from 'hatchable';
export const access = 'user';
export const methods = ['GET','POST','PATCH'];
export default async function(req,res) {
 const uid = req.user.id;
 const me = await db.query('SELECT display_name FROM member_profiles WHERE user_id=$1',[uid]);
 const myName = me.rows[0]?.display_name || 'Member';
 if (req.method === 'POST') {
  const b = req.body || {};
  const title = String(b.title || '').trim();
  if (!title || title.length > 180) return res.status(400).json({error:'Task title is required.'});
  const due = b.due_date || null;
  const r = await db.query('INSERT INTO company_tasks(created_by,assigned_to,title,details,due_date) VALUES($1,$2,$3,$4,$5) RETURNING id,title,details,status,due_date,created_at',[uid,String(b.assigned_to||'').trim().slice(0,200),title,String(b.details||'').trim().slice(0,3000),due]);
  return res.status(201).json({task:r.rows[0]});
 }
 if (req.method === 'PATCH') {
  const id = Number((req.body||{}).id);
  const status = String((req.body||{}).status||'');
  if (!Number.isInteger(id) || !['Open','In progress','Completed'].includes(status)) return res.status(400).json({error:'Invalid task update.'});
  const r = await db.query('UPDATE company_tasks SET status=$1 WHERE id=$2 AND (created_by=$3 OR assigned_to=$4) RETURNING id,status',[status,id,uid,myName]);
  if (!r.rows.length) return res.status(404).json({error:'Task not found or not assigned to you.'});
  return res.json({task:r.rows[0]});
 }
 const r = await db.query('SELECT id,created_by,assigned_to,title,details,status,due_date,created_at FROM company_tasks WHERE created_by=$1 OR assigned_to=$2 ORDER BY created_at DESC LIMIT 100',[uid,myName]);
 res.json({tasks:r.rows});
}