import {db} from 'hatchable';
import crypto from 'node:crypto';
export const access='user';
export const methods=['POST'];
const wc=crypto.webcrypto;
const encText=new TextEncoder();
function rawSecret(){const s=process.env.MEMBER_RECORDS_ENCRYPTION_KEY||'';if(s.length<32)throw new Error('Company portal security is not configured. Contact Elevate administration.');return encText.encode(s);}
async function digest(data){return wc.subtle.digest('SHA-256',data);}
async function hmac(data){const key=await wc.subtle.importKey('raw',await digest(rawSecret()),{name:'HMAC',hash:'SHA-256'},false,['sign']);return new Uint8Array(await wc.subtle.sign('HMAC',key,data));}
function b64(bytes){return Buffer.from(bytes).toString('base64');}
function randomBytes(n){const a=new Uint8Array(n);wc.getRandomValues(a);return a;}
async function enc(v){const iv=randomBytes(12),key=await wc.subtle.importKey('raw',await digest(rawSecret()),'AES-GCM',false,['encrypt']);const all=new Uint8Array(await wc.subtle.encrypt({name:'AES-GCM',iv,tagLength:128},key,encText.encode(v)));const data=all.slice(0,-16),tag=all.slice(-16);return [b64(iv),b64(tag),b64(data)].join('.');}
function normPhone(v){let s=String(v||'').replace(/[^0-9]/g,'');if(s.length===10&&s.startsWith('0'))s='254'+s.slice(1);else if(s.length===9)s='254'+s;return s;}
async function lookup(v){return Buffer.from(await hmac(encText.encode(normPhone(v)))).toString('hex');}
const clean=(v,n)=>String(v??'').trim().replace(/\s+/g,' ').slice(0,n);
async function hashPin(pin,salt){const material=await wc.subtle.importKey('raw',encText.encode(pin),'PBKDF2',false,['deriveBits']);const bits=await wc.subtle.deriveBits({name:'PBKDF2',salt:Buffer.from(salt,'base64'),iterations:210000,hash:'SHA-256'},material,256);return Buffer.from(bits).toString('base64');}
async function tokenFor(id){const payload=Buffer.from(JSON.stringify({id,exp:Date.now()+12*60*60*1000})).toString('base64url');const sig=Buffer.from(await hmac(encText.encode(payload))).toString('base64url');return payload+'.'+sig;}
export default async function(req,res){
 const b=req.body||{},companyId=clean(b.company_id,30).toUpperCase(),name=clean(b.full_name,120),phone=normPhone(b.phone_number),nationalId=clean(b.national_id,40),pin=String(b.pin||''),confirm=String(b.confirm_pin||'');
 if(!/^EID-[0-9]{4}-[0-9]{4}$/.test(companyId)||!name||phone.length<9||phone.length>15||!nationalId||!/^[0-9]{6}$/.test(pin)||pin!==confirm)return res.status(400).json({error:'Enter a valid approved Elevate ID, full name, phone number, national ID number and matching six-digit PIN.'});
 try{
  const a=await db.query("SELECT id,full_name,status FROM company_id_applications WHERE company_id=$1 AND member_user_id=$2 AND status='approved'",[companyId,req.user.id]);
  if(!a.rows.length)return res.status(404).json({error:'This approved Elevate ID is not linked to your signed-in Elevate account. Sign in using the account that applied for the ID.'});
  if(name.toLocaleLowerCase()!==a.rows[0].full_name.toLocaleLowerCase())return res.status(409).json({error:'The name does not match your approved ID application.'});
  const phoneLookup=await lookup(phone);
  const exists=await db.query('SELECT id FROM company_portal_members WHERE application_id=$1 OR phone_lookup=$2',[a.rows[0].id,phoneLookup]);
  if(exists.rows.length)return res.status(409).json({error:'A Company Member Portal account already exists for this ID or phone number. Sign in instead.'});
  const salt=b64(randomBytes(16)),pinHash=await hashPin(pin,salt),phoneCipher=await enc(phone),nationalCipher=await enc(nationalId);
  const m=await db.query("INSERT INTO company_portal_members(application_id,company_id,full_name,phone_cipher,phone_lookup,national_id_cipher,pin_salt,pin_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,company_id,full_name,status",[a.rows[0].id,companyId,name,phoneCipher,phoneLookup,nationalCipher,salt,pinHash]);
  return res.status(201).json({token:await tokenFor(m.rows[0].id),member:m.rows[0],message:'Your Company Member Portal account has been created.'});
 }catch(e){console.error('[company-portal-register]',e?.name||'Error',e?.message||'unknown');return res.status(503).json({error:e.message?.includes('security')?e.message:'Unable to create the Company Portal account right now.'});}
}