import { db, admin } from 'hatchable';
export const access = 'admin';
export const methods = ['GET','POST','DELETE'];
export default async function(req,res) {
 const owner = await admin.profile(req);
 if (!owner || owner.handle !== 'christopherkaranihosea') return res.status(403).send('Owner access only.');
 if (req.method === 'POST') {
  const b=req.body||{},title=String(b.title||'').trim(),type=String(b.opportunity_type||'Other');
  const allowed=['Scholarship','Bursary','Internship','Attachment','Job','Training','Campus event','Other'];
  if (!title || title.length>180 || !allowed.includes(type)) return res.status(400).json({error:'Enter a valid title and opportunity type.'});
  const link=String(b.application_link||'').trim();
  if (link && !/^https:\/\//i.test(link)) return res.status(400).json({error:'Application links must start with https://'});
  const r=await db.query('INSERT INTO student_opportunities(created_by,title,opportunity_type,description,eligibility,deadline,application_link) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[req.member.id,title,type,String(b.description||'').slice(0,4000),String(b.eligibility||'').slice(0,2000),b.deadline||null,link]);
  await db.query("SELECT elevate_add_notifications(ARRAY(SELECT user_id FROM member_profiles WHERE user_id<>$1),$1,'opportunity','New student opportunity',$2,'students',$3)",[req.member.id,title,'opportunity:'+r.rows[0].id]);
  return res.status(201).json({opportunity:r.rows[0]});
 }
 if (req.method === 'DELETE') {
  const id=Number((req.body||{}).id);
  if (!Number.isInteger(id) || id<1) return res.status(400).json({error:'Invalid opportunity.'});
  await db.query('UPDATE student_opportunities SET is_active=FALSE WHERE id=$1',[id]);
  return res.json({deleted:true});
 }
 const r=await db.query('SELECT * FROM student_opportunities ORDER BY created_at DESC LIMIT 200');
 res.json({opportunities:r.rows});
}