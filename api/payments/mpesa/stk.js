import {db,config} from 'hatchable';
export const access='user';
export const methods=['POST'];
const clean=(v,n)=>String(v??'').trim().slice(0,n);
const phone=v=>{let s=String(v||'').replace(/[\s()-]/g,'');if(s.startsWith('+'))s=s.slice(1);if(s.startsWith('0'))s='254'+s.slice(1);if(s.startsWith('7')||s.startsWith('1'))s='254'+s;return /^254[17]\d{8}$/.test(s)?s:''};
const val=async k=>{try{return await config.get(k)}catch(e){return null}};
export default async function(req,res){
 const me=req.user.id,b=req.body||{},to=phone(b.phone_number);
 if(!to)return res.status(400).json({error:'Enter a valid Kenyan Safaricom phone number, for example 07XXXXXXXX.'});
 const [consumerKey,consumerSecret,shortcode,passkey,callbackToken,env,transactionType,callbackUrl]=await Promise.all(['MPESA_CONSUMER_KEY','MPESA_CONSUMER_SECRET','MPESA_SHORTCODE','MPESA_PASSKEY','MPESA_CALLBACK_TOKEN','MPESA_ENV','MPESA_TRANSACTION_TYPE','MPESA_CALLBACK_URL'].map(val));
 if(!consumerKey||!consumerSecret||!shortcode||!passkey||!callbackToken)return res.status(503).json({error:'M-Pesa is not configured yet. The Elevate owner must add Daraja Consumer Key, Consumer Secret, Shortcode, Passkey and a private Callback Token in Hatchable project Setup.'});
 const base=String(env||'sandbox').toLowerCase()==='production'?'https://api.safaricom.co.ke':'https://sandbox.safaricom.co.ke';
 let purpose='',ref=Number(b.reference_id),amount=0;
 if(b.kind==='marketplace'){
  const q=await db.query("SELECT id,amount_kes FROM marketplace_orders WHERE id=$1 AND buyer_user_id=$2 AND status='pending_payment'",[ref,me]);
  if(!q.rows.length)return res.status(404).json({error:'Marketplace order not found or already paid.'});
  purpose='marketplace_order';amount=Number(q.rows[0].amount_kes);
 }else if(b.kind==='telco_bundle'){
  const q=await db.query("SELECT id,amount_kes FROM telco_bundle_orders WHERE id=$1 AND user_id=$2 AND status='pending_payment'",[ref,me]);
  if(!q.rows.length)return res.status(404).json({error:'Bundle order not found or already paid.'});
  purpose='telco_bundle';amount=Number(q.rows[0].amount_kes);
 }else if(b.kind==='service_credit'){
  const q=await db.query("SELECT id,amount_kes FROM service_credit_packages WHERE id=$1 AND active=true",[ref]);
  if(!q.rows.length)return res.status(404).json({error:'Credit package not found.'});
  purpose='service_credit';amount=Number(q.rows[0].amount_kes);
 }else return res.status(400).json({error:'Unsupported checkout type.'});
 if(!Number.isSafeInteger(amount)||amount<1)return res.status(400).json({error:'The checkout amount must be a whole number of Kenyan shillings.'});
 let payment;
 try{
  const ins=await db.query("INSERT INTO mpesa_payments(user_id,purpose,reference_id,amount_kes,phone_number) VALUES($1,$2,$3,$4,$5) RETURNING id",[me,purpose,ref,amount,to]);
  payment=ins.rows[0];
  const auth=btoa(String(consumerKey)+':'+String(consumerSecret));
  const tr=await fetch(base+'/oauth/v1/generate?grant_type=client_credentials',{headers:{Authorization:'Basic '+auth},timeout_ms:10000});
  if(!tr.ok)throw new Error('Daraja authentication failed.');
  const td=await tr.json();if(!td.access_token)throw new Error('Daraja did not return an access token.');
  const stamp=new Date().toISOString().replace(/[-:TZ.]/g,'').slice(0,14);
  const password=btoa(String(shortcode)+String(passkey)+stamp);
  const cb=String(callbackUrl||'https://elevate-system-hub.hatchable.site/api/payments/mpesa/callback').trim()+(callbackToken?'?token='+encodeURIComponent(callbackToken):'');
  const payload={BusinessShortCode:String(shortcode),Password:password,Timestamp:stamp,TransactionType:String(transactionType||'CustomerPayBillOnline'),Amount:amount,PartyA:to,PartyB:String(shortcode),PhoneNumber:to,CallBackURL:cb,AccountReference:'ELV'+payment.id,TransactionDesc:'Elevate System checkout'};
  const sr=await fetch(base+'/mpesa/stkpush/v1/processrequest',{method:'POST',headers:{Authorization:'Bearer '+td.access_token,'Content-Type':'application/json'},body:JSON.stringify(payload),timeout_ms:15000});
  const sd=await sr.json().catch(()=>({}));
  if(!sr.ok||sd.ResponseCode!=='0'||!sd.CheckoutRequestID)throw new Error(clean(sd.errorMessage||sd.ResponseDescription||sd.CustomerMessage||'Safaricom did not accept the STK Push request.',240));
  await db.query("UPDATE mpesa_payments SET merchant_request_id=$1,checkout_request_id=$2 WHERE id=$3",[clean(sd.MerchantRequestID,120),clean(sd.CheckoutRequestID,120),payment.id]);
  return res.status(202).json({payment_id:payment.id,status:'pending',message:sd.CustomerMessage||'M-Pesa prompt sent. Enter your M-Pesa PIN on your phone to approve the payment.'});
 }catch(e){
  if(payment?.id)await db.query("UPDATE mpesa_payments SET status='failed',result_description=$1 WHERE id=$2 AND status='pending'",[clean(e.message,240),payment.id]).catch(()=>{});
  console.error('M-Pesa STK initiation failed',{message:e.message});
  return res.status(502).json({error:'Could not start M-Pesa checkout: '+clean(e.message,180)});
 }
}