import {db,storage} from 'hatchable';
export const access='user';
export const methods=['GET'];
export default async function(req,res){
 const r=await db.query("SELECT a.company_id,a.full_name,a.date_of_birth,a.country,a.county,a.location,a.sub_location,a.gender,a.photo_key,a.status,a.created_at,a.reviewed_at,m.account_code FROM company_id_applications a LEFT JOIN member_profiles m ON m.user_id=a.member_user_id WHERE a.member_user_id=$1 AND a.status='approved' AND a.company_id IS NOT NULL ORDER BY a.reviewed_at DESC NULLS LAST,a.created_at DESC LIMIT 20",[req.user.id]);
 const cards=await Promise.all(r.rows.map(async x=>({company_id:x.company_id,full_name:x.full_name,date_of_birth:x.date_of_birth,country:x.country,county:x.county,location:x.location,sub_location:x.sub_location,gender:x.gender,account_code:x.account_code||'',photo_url:x.photo_key?await storage.url(x.photo_key):'',has_photo:!!x.photo_key,verification_status:'approved',created_at:x.created_at,reviewed_at:x.reviewed_at})));
 return res.json({card:cards[0]||null,cards,message:cards.length?'Approved Elevate IDs linked to your member account.':'Your Elevate Company ID has not yet been approved.'});
}