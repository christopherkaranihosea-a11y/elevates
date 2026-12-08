import {db,admin} from 'hatchable';
export const access='admin';
export const methods=['GET','POST','DELETE'];
export default async function(req,res){
 const owner=await admin.profile(req);if(!owner||owner.handle!=='christopherkaranihosea')return res.status(403).json({error:'Owner access only.'});
 if(req.method==='GET'){const r=await db.query('SELECT a.user_id,p.display_name,p.account_code,a.created_at FROM company_admins a LEFT JOIN member_profiles p ON p.user_id=a.user_id ORDER BY a.created_at DESC');return res.json({admins:r.rows});}
 const b=req.body||{},code=String(b.account_code||'').trim().toUpperCase();
 const m=await db.query('SELECT user_id FROM member_profiles WHERE upper(account_code)=$1',[code]);if(!m.rows.length)return res.status(404).json({error:'Member account not found.'});
 if(req.method==='DELETE'){await db.query('DELETE FROM company_admins WHERE user_id=$1',[m.rows[0].user_id]);return res.json({removed:true});}
 await db.query('INSERT INTO company_admins(user_id,granted_by) VALUES($1,$2) ON CONFLICT(user_id) DO NOTHING',[m.rows[0].user_id,owner.handle]);
 return res.status(201).json({granted:true});
}