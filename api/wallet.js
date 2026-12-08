import { db } from 'hatchable';
export const access = 'user';
export const methods = ['GET','POST'];
const enc = new TextEncoder();
function hex(bytes){return Array.from(new Uint8Array(bytes)).map(x=>x.toString(16).padStart(2,'0')).join('')}
function unhex(s){const a=new Uint8Array(s.length/2);for(let i=0;i<a.length;i++)a[i]=parseInt(s.slice(i*2,i*2+2),16);return a}
async function verifyPin(uid,pin){
 const q=await db.query('SELECT pin_salt,pin_hash,failed_attempts,locked_until FROM account_security WHERE user_id=$1',[uid]);
 if(!q.rows.length)return {ok:false,missing:true};
 const row=q.rows[0];
 if(row.locked_until&&new Date(row.locked_until).getTime()>Date.now())return {ok:false,locked:true};
 const key=await crypto.subtle.importKey('raw',enc.encode(String(pin)),'PBKDF2',false,['deriveBits']);
 const actual=hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:unhex(row.pin_salt),iterations:210000,hash:'SHA-256'},key,256));
 let diff=0;for(let i=0;i<actual.length;i++)diff|=actual.charCodeAt(i)^row.pin_hash.charCodeAt(i);
 if(diff!==0){
  await db.query("UPDATE account_security SET failed_attempts=failed_attempts+1,locked_until=CASE WHEN failed_attempts+1>=5 THEN now()+interval '15 minutes' ELSE locked_until END WHERE user_id=$1",[uid]);
  return {ok:false};
 }
 await db.query('UPDATE account_security SET failed_attempts=0,locked_until=NULL,pin_verified_at=now() WHERE user_id=$1',[uid]);
 return {ok:true};
}
export default async function(req,res) {
 const uid = req.user.id;
 if (req.method === 'POST') {
  const b = req.body || {};
  const check=await verifyPin(uid,b.pin);
  if(check.missing)return res.status(403).json({error:'Create your six-digit security PIN in My Account before sending OC.'});
  if(check.locked)return res.status(429).json({error:'PIN locked after repeated incorrect attempts. Try again in 15 minutes.'});
  if(!check.ok)return res.status(401).json({error:'Incorrect security PIN. No OC was transferred.'});
  const receiver = String(b.account_code || '').trim().toUpperCase();
  const amount = Number(b.amount);
  const note = String(b.note || '').trim().slice(0,180);
  if (!receiver || !Number.isSafeInteger(amount) || amount < 1 || amount > 1000000) return res.status(400).json({error:'Enter a valid recipient account code and a whole OC amount.'});
  const to = await db.query('SELECT user_id FROM member_profiles WHERE account_code=$1',[receiver]);
  if (!to.rows.length) return res.status(404).json({error:'Recipient account not found.'});
  if (to.rows[0].user_id === uid) return res.status(400).json({error:'You cannot send OC to yourself.'});
  const current = await db.query('SELECT balance FROM member_profiles WHERE user_id=$1',[uid]);
  if (!current.rows.length || Number(current.rows[0].balance) < amount) return res.status(400).json({error:'Insufficient OC balance.'});
  try {
   const tx = await db.transaction([
    {sql:'UPDATE member_profiles SET balance=balance-$1 WHERE user_id=$2 RETURNING user_id',params:[amount,uid]},
    {sql:'SELECT 1',params:[]},
    {sql:'UPDATE member_profiles SET balance=balance+$1 WHERE user_id=$2 RETURNING user_id',params:[amount,to.rows[0].user_id]},
    {sql:'INSERT INTO oc_transfers(sender_user_id,receiver_user_id,amount,note) VALUES($1,$2,$3,$4) RETURNING id,amount,note,created_at',params:[uid,to.rows[0].user_id,amount,note]}
   ]);
   if (!tx.results[0].rows.length) return res.status(400).json({error:'Insufficient OC balance.'});
   return res.status(201).json({transfer:tx.results[3].rows[0]});
  } catch(e) { return res.status(400).json({error:'Transfer failed; no funds were moved. Please retry.'}); }
 }
 const p = await db.query('SELECT display_name,account_code,balance FROM member_profiles WHERE user_id=$1',[uid]);
 const h = await db.query(`SELECT t.id,t.amount,t.note,t.created_at,
 CASE WHEN t.sender_user_id=$1 THEN 'sent' ELSE 'received' END AS direction,
 CASE WHEN t.sender_user_id=$1 THEN rp.display_name ELSE sp.display_name END AS other_name,
 CASE WHEN t.sender_user_id=$1 THEN rp.account_code ELSE sp.account_code END AS other_account
 FROM oc_transfers t
 JOIN member_profiles sp ON sp.user_id=t.sender_user_id
 JOIN member_profiles rp ON rp.user_id=t.receiver_user_id
 WHERE t.sender_user_id=$1 OR t.receiver_user_id=$1
 ORDER BY t.created_at DESC LIMIT 50`,[uid]);
 res.json({wallet:p.rows[0],transactions:h.rows,currency:{name:'Online Currency',symbol:'OC',fictional:true}});
}