import {db} from 'hatchable';
export const access='user';
export const methods=['GET'];
export default async function(req,res){
 const id=Number(req.query.id);
 if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Invalid payment reference.'});
 const r=await db.query("SELECT id,status,amount_kes,mpesa_receipt,result_description,created_at,paid_at FROM mpesa_payments WHERE id=$1 AND user_id=$2",[id,req.user.id]);
 if(!r.rows.length)return res.status(404).json({error:'Payment not found.'});
 return res.json({payment:r.rows[0]});
}