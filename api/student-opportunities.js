import { db } from 'hatchable';
export const access='user';
export const methods=['GET'];
export default async function(req,res) {
 const r=await db.query("SELECT id,title,opportunity_type,description,eligibility,deadline,application_link,created_at FROM student_opportunities WHERE is_active=TRUE ORDER BY CASE WHEN deadline IS NULL THEN 1 ELSE 0 END, deadline ASC, created_at DESC LIMIT 100");
 res.json({opportunities:r.rows});
}