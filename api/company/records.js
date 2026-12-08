import {db,storage} from 'hatchable';
import crypto from 'node:crypto';
export const access='user';
export const methods=['GET','POST'];
const clean=(v,n)=>String(v||'').trim().slice(0,n);
function key(){const s=process.env.MEMBER_RECORDS_ENCRYPTION_KEY||'';if(s.length<32)throw new Error('Company records are locked until the owner configures MEMBER_RECORDS_ENCRYPTION_KEY (at least 32 characters) in project Secrets.');return crypto.createHash('sha256').update(s).digest();}
function enc(v){if(!v)return '';const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key(),iv);const data=Buffer.concat([c.update(v,'utf8'),c.final()]);return [iv.toString('base64'),c.getAuthTag().toString('base64'),data.toString('base64')].join('.');}
function dec(v){if(!v)return '';const [iv,tag,data]=v.split('.');const d=crypto.createDecipheriv('aes-256-gcm',key(),Buffer.from(iv,'base64'));d.setAuthTag(Buffer.from(tag,'base64'));return Buffer.concat([d.update(Buffer.from(data,'base64')),d.final()]).toString('utf8');}
async function allowed(id){const r=await db.query('SELECT 1 FROM company_admins WHERE user_id=$1',[id]);return r.rows.length>0;}
async function reserveId(recordId){for(let i=0;i<100;i++){const digits=String(crypto.randomInt(0,100000000)).padStart(8,'0'),candidate='EID-'+digits.slice(0,4)+'-'+digits.slice(4);const r=await db.query("INSERT INTO company_id_registry(company_id,source,source_record_id,status) VALUES($1,'legacy_record',$2,'reserved') ON CONFLICT(company_id) DO NOTHING RETURNING company_id",[candidate,recordId]);if(r.rows.length)return candidate;}throw new Error('Unable to allocate a unique Elevate ID.');}
export default async function(req,res){
 const me=req.user.id;if(!await allowed(me))return res.status(403).json({error:'Company Desk registration is restricted to authorised company administrators.'});
 if(req.method==='GET'){
  try{const r=await db.query('SELECT id,account_code,full_name,registration_cipher,phone_cipher,id_cipher,notes,company_id,verification_status,photo_key,created_at FROM company_member_records ORDER BY created_at DESC LIMIT 500');
   return res.json({records:await Promise.all(r.rows.map(async x=>({id:x.id,account_code:x.account_code,full_name:x.full_name,registration_number:dec(x.registration_cipher),phone_number:dec(x.phone_cipher),id_number:dec(x.id_cipher),notes:x.notes,company_id:x.company_id,verification_status:x.verification_status,photo_key:x.photo_key,photo_url:x.photo_key?await storage.url(x.photo_key):'',created_at:x.created_at})))});
  }catch(e){return res.status(503).json({error:e.message.includes('MEMBER_RECORDS')?e.message:'Could not decrypt company records. Check the encryption secret.'});}
 }
 const b=req.body||{};
 if(b.action==='approve'){
  const recordId=Number(b.id);if(!Number.isSafeInteger(recordId)||recordId<1)return res.status(400).json({error:'Select a valid member record.'});
  const rec=await db.query('SELECT id,account_code,full_name,verification_status FROM company_member_records WHERE id=$1',[recordId]);
  if(!rec.rows.length)return res.status(404).json({error:'Member record not found.'});
   if(rec.rows[0].verification_status!=='pending')return res.status(409).json({error:'This Company Desk record has already been processed. Do not issue a second ID.'});
  const match=await db.query('SELECT display_name FROM member_profiles WHERE upper(account_code)=upper($1)',[rec.rows[0].account_code]);
  if(!match.rows.length)return res.status(404).json({error:'The Elevate account could not be verified.'});
  const norm=x=>String(x||'').trim().replace(/\s+/g,' ').toLocaleLowerCase();
  if(norm(match.rows[0].display_name)!==norm(rec.rows[0].full_name))return res.status(409).json({error:'The entered name does not match the name on the Elevate account. Correct the record before approval.'});
  const issued=await reserveId(recordId);
  const done=await db.query("UPDATE company_member_records SET company_id=$1,verification_status='approved',verified_by=$2,verified_at=now(),updated_at=now() WHERE id=$3 AND verification_status='pending' RETURNING id,account_code,full_name,company_id,verification_status,photo_key",[issued,me,recordId]);
  if(!done.rows.length){await db.query("UPDATE company_id_registry SET status='void' WHERE company_id=$1",[issued]);return res.status(409).json({error:'This record was processed by another administrator. Refresh the list.'});}
  await db.query("UPDATE company_id_registry SET status='active' WHERE company_id=$1",[issued]);
  return res.json({record:done.rows[0],message:'Member verified and unique Elevate ID issued.'});
 }
 const code=clean(b.account_code,40).toUpperCase(),name=clean(b.full_name,120),reg=clean(b.registration_number,120),phone=clean(b.phone_number,40),idno=clean(b.id_number,80),notes=clean(b.notes,1000);
 if(!code||!name||!reg||!phone)return res.status(400).json({error:'Enter the existing Elevate account code, full name, membership/reference number and phone number.'});
 const m=await db.query('SELECT user_id,account_code,display_name FROM member_profiles WHERE upper(account_code)=$1',[code]);
 if(!m.rows.length)return res.status(404).json({error:'That account number is not registered in Elevate. Create the member account first.'});
 const norm=x=>String(x||'').trim().replace(/\s+/g,' ').toLocaleLowerCase();
 if(norm(m.rows[0].display_name)!==norm(name))return res.status(409).json({error:'The name does not match the existing Elevate account. Check the spelling before saving.'});
 try{
  const r=await db.query("INSERT INTO company_member_records(account_code,full_name,registration_cipher,phone_cipher,id_cipher,notes,created_by,verification_status,company_id,verified_by,verified_at) VALUES($1,$2,$3,$4,$5,$6,$7,'pending',NULL,'',NULL) ON CONFLICT(account_code) DO UPDATE SET full_name=EXCLUDED.full_name,registration_cipher=EXCLUDED.registration_cipher,phone_cipher=EXCLUDED.phone_cipher,id_cipher=EXCLUDED.id_cipher,notes=EXCLUDED.notes,created_by=EXCLUDED.created_by,verification_status='pending',company_id=NULL,verified_by='',verified_at=NULL,updated_at=now() RETURNING id,account_code,full_name,verification_status,created_at",[code,name,enc(reg),enc(phone),enc(idno),notes,me]);
  return res.status(201).json({record:r.rows[0],message:'Details saved. Confirm the membership reference and phone number, then approve to issue the unique Elevate ID.'});
 }catch(e){return res.status(503).json({error:e.message.includes('MEMBER_RECORDS')?e.message:'Could not save the protected member record.'});}
}