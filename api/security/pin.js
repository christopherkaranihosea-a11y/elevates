import { db } from 'hatchable';
export const access = 'user';
export const methods = ['GET','POST'];
const enc = new TextEncoder();
function hex(bytes){return Array.from(new Uint8Array(bytes)).map(x=>x.toString(16).padStart(2,'0')).join('')}
function unhex(s){const a=new Uint8Array(s.length/2);for(let i=0;i<a.length;i++)a[i]=parseInt(s.slice(i*2,i*2+2),16);return a}
async function derive(pin,salt){const key=await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:unhex(salt),iterations:210000,hash:'SHA-256'},key,256))}
export async function verifyAccountPin(uid,pin){
 const q=await db.query('SELECT pin_salt,pin_hash,failed_attempts,locked_until FROM account_security WHERE user_id=$1',[uid]);
 if(!q.rows.length)return {ok:false,missing:true};
 const row=q.rows[0];
 if(row.locked_until && new Date(row.locked_until).getTime()>Date.now())return {ok:false,locked:true};
 const actual=await derive(String(pin),row.pin_salt);
 let diff=0;for(let i=0;i<actual.length;i++)diff|=actual.charCodeAt(i)^row.pin_hash.charCodeAt(i);
 if(diff!==0){
  await db.query("UPDATE account_security SET failed_attempts=failed_attempts+1,locked_until=CASE WHEN failed_attempts+1>=5 THEN now()+interval '15 minutes' ELSE locked_until END WHERE user_id=$1",[uid]);
  return {ok:false};
 }
 await db.query('UPDATE account_security SET failed_attempts=0,locked_until=NULL,pin_verified_at=now() WHERE user_id=$1',[uid]);
 return {ok:true};
}
export default async function(req,res){
 const uid=req.user.id;
 if(req.method==='GET'){
  const q=await db.query('SELECT pin_set_at FROM account_security WHERE user_id=$1',[uid]);
  return res.json({pin_configured:!!q.rows.length});
 }
 const b=req.body||{},action=String(b.action||'');
 const pin=String(b.pin||'');
 if(!/^\d{6}$/.test(pin))return res.status(400).json({error:'PIN must contain exactly six digits.'});
 if(action==='set'){
  if(pin!==String(b.confirm_pin||''))return res.status(400).json({error:'The PIN entries do not match.'});
  const existing=await db.query('SELECT user_id FROM account_security WHERE user_id=$1',[uid]);
  if(existing.rows.length)return res.status(409).json({error:'A PIN already exists. Verify it before changing it.'});
  const salt=hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash=await derive(pin,salt);
  await db.query('INSERT INTO account_security(user_id,pin_salt,pin_hash) VALUES($1,$2,$3)',[uid,salt,hash]);
  return res.json({ok:true,message:'Your security PIN has been created.'});
 }
 if(action==='verify'){
  const result=await verifyAccountPin(uid,pin);
  if(result.missing)return res.status(409).json({error:'Create your security PIN first.'});
  if(result.locked)return res.status(429).json({error:'Too many incorrect attempts. Try again in 15 minutes.'});
  if(!result.ok)return res.status(401).json({error:'Incorrect PIN. Check it and try again.'});
  return res.json({ok:true,message:'PIN verified.'});
 }
 if(action==='change'){
  const old=await verifyAccountPin(uid,String(b.current_pin||''));
  if(!old.ok)return res.status(old.locked?429:401).json({error:old.locked?'PIN locked for 15 minutes.':'Current PIN is incorrect.'});
  const salt=hex(crypto.getRandomValues(new Uint8Array(16))),hash=await derive(pin,salt);
  await db.query('UPDATE account_security SET pin_salt=$1,pin_hash=$2,pin_set_at=now(),failed_attempts=0,locked_until=NULL WHERE user_id=$3',[salt,hash,uid]);
  return res.json({ok:true,message:'PIN changed.'});
 }
 return res.status(400).json({error:'Unsupported PIN action.'});
}