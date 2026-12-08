import {db,storage} from 'hatchable';
export const access='user';
export const methods=['GET','POST'];
const clean=(v,n)=>String(v||'').trim().slice(0,n);
export default async function(req,res){
 const me=req.user.id;
 await db.query('INSERT INTO service_wallets(user_id) VALUES($1) ON CONFLICT DO NOTHING',[me]);
 if(req.method==='GET'){
  const [w,p,t]=await Promise.all([
   db.query('SELECT sms_credits,video_credits FROM service_wallets WHERE user_id=$1',[me]),
   db.query('SELECT service,credits FROM service_prices ORDER BY service'),
   db.query('SELECT id,credit_type,amount,kind,reference,created_at FROM service_transactions WHERE user_id=$1 ORDER BY id DESC LIMIT 50',[me])
  ]);
  return res.json({wallet:w.rows[0],prices:p.rows,transactions:t.rows});
 }
 const b=req.body||{};
 if(b.action==='watch_video'){const post=await db.query('SELECT video_key FROM posts WHERE id=$1',[Number(b.post_id)]);if(!post.rows[0]?.video_key)return res.status(404).json({error:'Video post not found.'});const costRow=await db.query("SELECT credits FROM service_prices WHERE service='video_view'");const cost=Number(costRow.rows[0]?.credits||5);const d=await db.query('UPDATE service_wallets SET video_credits=video_credits-$1,updated_at=now() WHERE user_id=$2 AND video_credits >= $1 RETURNING video_credits',[cost,me]);if(!d.rows.length)return res.status(402).json({error:'You do not have enough video bundle credits. Buy a video bundle in Services.',balance:0});await db.query("INSERT INTO service_transactions(user_id,service,credit_type,amount,kind,reference) VALUES($1,'video_view','video',$2,'usage',$3)",[me,cost,'Video post '+b.post_id]);return res.json({allowed:true,credits_charged:cost,balance:d.rows[0].video_credits,video_url:await storage.url(post.rows[0].video_key)});}
 if(b.action==='request_purchase'){
  const type=b.credit_type==='video'?'video':b.credit_type==='sms'?'sms':'';
  const credits=Number(b.credits),amount=Number(b.amount_kes),method=['manual','mpesa','card'].includes(b.payment_method)?b.payment_method:'manual';
  const ref=clean(b.payment_reference,100);
  if(!type||!Number.isSafeInteger(credits)||credits<1||credits>100000||!Number.isFinite(amount)||amount<=0||amount>1000000)return res.status(400).json({error:'Enter a valid credit package and payment amount.'});
  if(method!=='manual')return res.status(409).json({error:'Online checkout is not active yet. Use manual payment request until the M-Pesa/card provider is connected.'});
  const r=await db.query("INSERT INTO service_payment_requests(user_id,credit_type,credits,payment_method,payment_reference,amount_kes) VALUES($1,$2,$3,'manual',$4,$5) RETURNING id,status",[me,type,credits,ref,amount]);
  return res.status(201).json({request:r.rows[0],message:'Payment request submitted. Credits are added after an administrator verifies payment.'});
 }
 return res.status(400).json({error:'Unknown service action.'});
}