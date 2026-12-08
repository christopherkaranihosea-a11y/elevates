import {db,admin} from 'hatchable';
export const access='admin';
export const methods=['GET','POST'];
export default async function(req,res){
 const owner=await admin.profile(req);if(!owner||owner.handle!=='christopherkaranihosea')return res.status(403).json({error:'Owner access only.'});
 if(req.method==='GET'){const r=await db.query("SELECT id,user_id,credit_type,credits,payment_method,payment_reference,amount_kes,status,created_at FROM service_payment_requests ORDER BY created_at DESC LIMIT 200");return res.json({requests:r.rows});}
 const id=Number(req.body?.id),decision=req.body?.decision==='approve'?'approved':'rejected';if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Invalid payment request.'});
 const r=await db.query("UPDATE service_payment_requests SET status=$1,reviewed_at=now(),reviewed_by=$2 WHERE id=$3 AND status='pending' RETURNING user_id,credit_type,credits,payment_reference",[decision,owner.handle,id]);
 if(!r.rows.length)return res.status(404).json({error:'Pending payment request not found.'});
 if(decision==='approved'){
  const x=r.rows[0],col=x.credit_type==='sms'?'sms_credits':'video_credits';
  await db.query('INSERT INTO service_wallets(user_id) VALUES($1) ON CONFLICT DO NOTHING',[x.user_id]);
  await db.query('UPDATE service_wallets SET '+col+'='+col+'+$1,updated_at=now() WHERE user_id=$2',[x.credits,x.user_id]);
  await db.query("INSERT INTO service_transactions(user_id,service,credit_type,amount,kind,reference) VALUES($1,'purchase',$2,$3,'purchase',$4)",[x.user_id,x.credit_type,x.credits,x.payment_reference||('Request '+id)]);
 }
 return res.json({updated:true,status:decision});
}