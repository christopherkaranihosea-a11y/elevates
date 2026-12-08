import {db,config} from 'hatchable';
export const access='user';
export const methods=['POST'];
const clean=(v,n)=>String(v??'').trim().slice(0,n);
const phone=v=>{let s=String(v||'').replace(/[\s()-]/g,'');if(s.startsWith('+'))s=s.slice(1);if(s.startsWith('0'))s='254'+s.slice(1);if(s.startsWith('7')||s.startsWith('1'))s='254'+s;return /^254[17]\d{8}$/.test(s)?s:''};
const val=async k=>{try{return await config.get(k)}catch(e){return null}};
export default async function(req,res){
 const me=req.user.id,b=req.body||{},to=phone(b.phone_number),message=clean(b.message,500),clientId=clean(b.client_request_id,80);
 if(!to||message.length<1||!clientId)return res.status(400).json({error:'Enter a valid Kenyan mobile number and message.'});
 const [key,username,sender,env]=await Promise.all(['AT_API_KEY','AT_USERNAME','AT_SENDER_ID','AT_ENV'].map(val));
 if(!key||!username||!sender)return res.status(503).json({error:'External SMS is not configured. The Elevate owner must add Africa\'s Talking API key, username and approved sender ID in Hatchable Setup.'});
 const unicode=/[^\x00-\x7F]/.test(message),units=unicode?message.length:message.length;
 const segments=unicode?(units<=70?1:Math.ceil(units/67)):(units<=160?1:Math.ceil(units/153));
 const old=await db.query("SELECT id,status FROM external_sms_messages WHERE user_id=$1 AND client_request_id=$2",[me,clientId]);
 if(old.rows.length)return res.json({message_id:old.rows[0].id,status:old.rows[0].status,duplicate:true});
 await db.query("INSERT INTO service_wallets(user_id) VALUES($1) ON CONFLICT DO NOTHING",[me]);
 const debit=await db.query("UPDATE service_wallets SET sms_credits=sms_credits-$1,updated_at=now() WHERE user_id=$2 AND sms_credits >= $1 RETURNING sms_credits",[segments,me]);
 if(!debit.rows.length)return res.status(402).json({error:'Not enough SMS credits. External SMS uses the same SMS credit balance as Elevate chat. Purchase an SMS credit package first.'});
 const inserted=await db.query("INSERT INTO external_sms_messages(user_id,client_request_id,recipient_phone,message_text,segments,credits_charged) VALUES($1,$2,$3,$4,$5,$5) RETURNING id",[me,clientId,to,message,segments]);
 const id=inserted.rows[0].id;
 try{
  const sandbox=String(env||'sandbox').toLowerCase()!=='production';
  const form=new URLSearchParams();form.set('username',String(username));form.set('to','+'+to);form.set('message',message);form.set('from',String(sender));
  const upstream=await fetch((sandbox?'https://api.sandbox.africastalking.com':'https://api.africastalking.com')+'/version1/messaging',{method:'POST',headers:{apiKey:String(key),Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},body:form.toString(),timeout_ms:15000});
  const data=await upstream.json().catch(()=>({}));
  const recipient=data.SMSMessageData?.Recipients?.[0];
  if(!upstream.ok||!recipient||Number(recipient.statusCode)!==101)throw new Error(clean(recipient?.status||data.SMSMessageData?.Message||data.errorMessage||'SMS provider did not accept the message.',220));
  await db.query("UPDATE external_sms_messages SET status='sent',provider_message_id=$1,provider_note=$2 WHERE id=$3",[clean(recipient.messageId,120),clean(recipient.status,120),id]);
  await db.query("INSERT INTO service_transactions(user_id,service,credit_type,amount,kind,reference) VALUES($1,'external_sms','sms',$2,'usage',$3)",[me,segments,'SMS to +'+to+' · '+id]);
  return res.status(202).json({message_id:id,status:'sent',segments,credits_charged:segments,provider_status:recipient.status||'Accepted'});
 }catch(e){
  await db.query("UPDATE service_wallets SET sms_credits=sms_credits+$1,updated_at=now() WHERE user_id=$2",[segments,me]);
  await db.query("UPDATE external_sms_messages SET status='failed',provider_note=$1 WHERE id=$2",[clean(e.message,240),id]);
  console.error('External SMS failed',{message:e.message});
  return res.status(502).json({error:'SMS could not be sent. Your credits have been returned. '+clean(e.message,160)});
 }
}