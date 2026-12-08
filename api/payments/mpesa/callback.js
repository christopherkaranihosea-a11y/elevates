import {db,config} from 'hatchable';
export const access='public';
export const methods=['POST'];
const clean=(v,n)=>String(v??'').trim().slice(0,n);
const val=async k=>{try{return await config.get(k)}catch(e){return null}};
const norm=v=>{let s=String(v??'').replace(/\D/g,'');if(s.startsWith('0'))s='254'+s.slice(1);if(s.startsWith('7')||s.startsWith('1'))s='254'+s;return s};
export default async function(req,res){
 const expected=await val('MPESA_CALLBACK_TOKEN');
 if(!expected)return res.status(503).json({Result:'Not configured'});
 if(String(req.query?.token||'')!==String(expected))return res.status(403).json({Result:'Rejected'});
 const cb=req.body?.Body?.stkCallback;
 if(!cb?.CheckoutRequestID)return res.status(200).json({Result:'Accepted'});
 const checkout=clean(cb.CheckoutRequestID,120),result=Number(cb.ResultCode);
 if(result!==0){
  await db.query("SELECT fail_elevate_mpesa_payment($1,$2,$3::jsonb)",[checkout,clean(cb.ResultDesc,240),JSON.stringify(req.body||{})]);
  return res.status(200).json({Result:'Accepted'});
 }
 const meta=cb.CallbackMetadata?.Item||[];
 const get=n=>meta.find(x=>x.Name===n)?.Value;
 const amount=Number(get('Amount')),receipt=clean(get('MpesaReceiptNumber'),40),paidPhone=norm(get('PhoneNumber'));
 if(!Number.isSafeInteger(amount)||!receipt||!paidPhone)return res.status(200).json({Result:'Accepted'});
 let settled;
 try{
  settled=await db.query("SELECT * FROM settle_elevate_mpesa_payment($1,$2,$3::jsonb,$4,$5,$6)",[receipt,clean(cb.ResultDesc,240),JSON.stringify(req.body||{}),checkout,amount,paidPhone]);
 }catch(e){
  console.error('M-Pesa callback settlement failed',JSON.stringify({message:e?.message||String(e),code:e?.code,detail:e?.detail,hint:e?.hint}));
  return res.status(200).json({Result:'Accepted'});
 }
 const payment=settled.rows?.[0];
 if(payment?.purpose==='telco_bundle'){
  try{
   const [key,username,productName,env]=await Promise.all(['AT_API_KEY','AT_USERNAME','AT_DATA_PRODUCT_NAME','AT_ENV'].map(val));
   if(key&&username){
    const q=await db.query("SELECT * FROM get_elevate_bundle_order_for_provider($1)",[payment.reference_id]);
    const o=q.rows[0];if(o){
     const sandbox=String(env||'sandbox').toLowerCase()!=='production';
     let url,body;
     if(o.category==='airtime'){
      url=(sandbox?'https://api.sandbox.africastalking.com':'https://api.africastalking.com')+'/version1/airtime/send';
      body={username,recipients:[{phoneNumber:'+'+o.recipient_phone,currencyCode:'KES',amount:'KES '+Number(o.airtime_value_kes||payment.amount_kes).toFixed(2)}]};
     }else{
      if(!productName)throw new Error("Africa's Talking data product name is not configured.");
      url=(sandbox?'https://bundles.sandbox.africastalking.com':'https://bundles.africastalking.com')+'/mobile/data/request';
      body={username,productName,recipients:[{phoneNumber:'+'+o.recipient_phone,quantity:Number(o.data_quantity),unit:o.data_unit,validity:o.validity,metadata:{elevateOrderId:String(o.order_id)}}]};
     }
     const rr=await fetch(url,{method:'POST',headers:{apiKey:String(key),Accept:'application/json','Content-Type':'application/json','Idempotency-Key':'elevate-bundle-'+o.order_id},body:JSON.stringify(body),timeout_ms:20000});
     const rd=await rr.json().catch(()=>({}));
     const entry=o.category==='airtime'?rd.responses?.[0]:rd.entries?.[0];
     const accepted=rr.ok&&(o.category==='airtime'?(entry?.status==='Sent'):!!entry?.transactionId);
     await db.query("SELECT update_elevate_bundle_provider_result($1,$2,$3,$4)",[o.order_id,accepted?'submitted':'pending',clean(entry?.requestId||entry?.transactionId,120),clean(entry?.status||entry?.errorMessage||rd.errorMessage||'Provider did not accept the fulfilment request.',240)]);
    }
   }
  }catch(e){console.error('Bundle fulfilment deferred',JSON.stringify({message:e?.message||String(e),order_id:payment.reference_id}));await db.query("SELECT update_elevate_bundle_provider_result($1,$2,$3,$4)",[payment.reference_id,'pending','',clean(e.message,240)]).catch(()=>{});}
 }
 return res.status(200).json({Result:'Accepted'});
}