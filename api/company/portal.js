import {db} from 'hatchable';
import crypto from 'node:crypto';
export const access='public';
export const methods=['POST','GET'];
const wc=crypto.webcrypto;
const encText=new TextEncoder();
function rawSecret(){const s=process.env.MEMBER_RECORDS_ENCRYPTION_KEY||'';if(s.length<32)throw new Error('Company portal security is not configured. Contact Elevate administration.');return encText.encode(s);}
async function digest(data){return wc.subtle.digest('SHA-256',data);}
async function hmac(data){const key=await wc.subtle.importKey('raw',await digest(rawSecret()),{name:'HMAC',hash:'SHA-256'},false,['sign']);return new Uint8Array(await wc.subtle.sign('HMAC',key,data));}
function safeEqual(a,b){if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;}
function normPhone(v){let s=String(v||'').replace(/[^0-9]/g,'');if(s.length===10&&s.startsWith('0'))s='254'+s.slice(1);else if(s.length===9)s='254'+s;return s;}
async function lookup(v){return Buffer.from(await hmac(encText.encode(normPhone(v)))).toString('hex');}
async function hashPin(pin,salt){const material=await wc.subtle.importKey('raw',encText.encode(pin),'PBKDF2',false,['deriveBits']);const bits=await wc.subtle.deriveBits({name:'PBKDF2',salt:Buffer.from(salt,'base64'),iterations:210000,hash:'SHA-256'},material,256);return Buffer.from(bits).toString('base64');}
async function tokenData(req){try{const h=req.headers?.authorization||req.headers?.Authorization||'';const t=String(h).replace(/^Bearer\s+/i,'');const [p,sig]=t.split('.');if(!p||!sig)return null;const expected=Buffer.from(await hmac(encText.encode(p))).toString('base64url');if(!safeEqual(Buffer.from(sig),Buffer.from(expected)))return null;const d=JSON.parse(Buffer.from(p,'base64url').toString());return d.exp>Date.now()?d:null;}catch{return null;}}
export default async function(req,res){
 try{
  if(req.method==='GET'){
   const t=await tokenData(req);if(!t)return res.status(401).json({error:'Please sign in to your Company Member Portal.'});
   const r=await db.query("SELECT company_id,full_name,status,created_at FROM company_portal_members WHERE id=$1",[t.id]);
   if(!r.rows.length||r.rows[0].status!=='active')return res.status(401).json({error:'Portal account not found or no longer active. Please contact Elevate administration.'});
   return res.json({member:r.rows[0]});
  }
  const b=req.body||{},action=String(b.action||'');
  if(action==='register')return res.status(403).json({error:'For security, portal registration must be completed while signed in to the main Elevate account that owns the approved ID.'});
  if(action!=='login')return res.status(400).json({error:'Unknown portal action.'});
  const phone=normPhone(b.phone_number),pin=String(b.pin||'');
  if(phone.length<9||phone.length>15||!/^[0-9]{6}$/.test(pin))return res.status(400).json({error:'Enter your phone number and six-digit PIN.'});
  const r=await db.query("SELECT id,company_id,full_name,status,pin_salt,pin_hash,failed_attempts,locked_until FROM company_portal_members WHERE phone_lookup=$1",[await lookup(phone)]);
  if(!r.rows.length||r.rows[0].status!=='active')return res.status(401).json({error:'Phone number or PIN is incorrect, or the portal account is inactive.'});
  const member=r.rows[0],locked=member.locked_until&&new Date(member.locked_until).getTime()>Date.now();
  if(locked)return res.status(429).json({error:'Too many incorrect PIN attempts. Try again after 15 minutes.'});
  const attempts=member.locked_until?0:Number(member.failed_attempts||0);
  const candidate=Buffer.from(await hashPin(pin,member.pin_salt)),stored=Buffer.from(member.pin_hash);
  if(!safeEqual(candidate,stored)){
   const next=attempts+1;
   await db.query("UPDATE company_portal_members SET failed_attempts=$1,locked_until=CASE WHEN $1>=5 THEN now()+interval '15 minutes' ELSE NULL END WHERE id=$2",[next,member.id]);
   return res.status(next>=5?429:401).json({error:next>=5?'Too many incorrect PIN attempts. Try again after 15 minutes.':'Phone number or PIN is incorrect.'});
  }
  await db.query('UPDATE company_portal_members SET last_login_at=now(),failed_attempts=0,locked_until=NULL WHERE id=$1',[member.id]);
  const payload=Buffer.from(JSON.stringify({id:member.id,exp:Date.now()+12*60*60*1000})).toString('base64url'),sig=Buffer.from(await hmac(encText.encode(payload))).toString('base64url');
  return res.json({token:payload+'.'+sig,member:{company_id:member.company_id,full_name:member.full_name,status:member.status},message:'Signed in to your Company Member Portal.'});
 }catch(e){console.error('[company-portal]',e?.name||'Error',e?.message||'unknown');return res.status(503).json({error:e.message?.includes('security')?e.message:'Unable to complete the Company Portal request.'});}
}