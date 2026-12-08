import {db,storage} from 'hatchable';
import crypto from 'node:crypto';
export const access='user';
export const methods=['GET','POST'];
const clean=(v,n)=>String(v??'').trim().replace(/\s+/g,' ').slice(0,n);
function validImage(buffer,type){const b=Buffer.from(buffer||[]);if(type==='image/jpeg')return b.length>3&&b[0]===0xff&&b[1]===0xd8&&b[2]===0xff;if(type==='image/png')return b.length>=8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));if(type==='image/webp')return b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';return false;}
function validDate(v){if(!v)return true;if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00.000Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===v&&d.getTime()<=Date.now();}
async function reserveId(source,recordId=null){
 for(let i=0;i<100;i++){
  const digits=String(crypto.randomInt(0,100000000)).padStart(8,'0'),candidate='EID-'+digits.slice(0,4)+'-'+digits.slice(4);
  const r=await db.query("INSERT INTO company_id_registry(company_id,source,source_record_id,status) VALUES($1,$2,$3,'reserved') ON CONFLICT(company_id) DO NOTHING RETURNING company_id",[candidate,source,recordId]);
  if(r.rows.length)return candidate;
 }
 throw new Error('Unable to allocate a unique Elevate ID. Please try again.');
}
export default async function(req,res){
 if(req.method==='GET'){
  const ref=clean(req.query?.ref,40).toUpperCase();
  if(!/^ELA-[A-F0-9]{8,32}$/.test(ref))return res.status(400).json({error:'Enter a valid application reference.'});
  const r=await db.query('SELECT id,application_ref,full_name,date_of_birth,country,county,location,sub_location,gender,status,company_id,photo_key,created_at FROM company_id_applications WHERE application_ref=$1 AND member_user_id=$2',[ref,req.user.id]);
  if(!r.rows.length)return res.status(404).json({error:'Application reference not found.'});
  const a=r.rows[0],appeals=await db.query('SELECT id,issue_description,status,admin_note,correction_method,submitted_at,corrected_at FROM company_id_appeals WHERE application_id=$1 AND member_user_id=$2 ORDER BY submitted_at DESC',[a.id,req.user.id]);
  let photoUrl=null;if(a.status==='approved'&&a.photo_key){try{photoUrl=await storage.url(a.photo_key);}catch(e){console.error('[company-id-apply] photo URL error',e?.message||'unknown');}}
  return res.json({application:{id:a.id,application_ref:a.application_ref,full_name:a.full_name,date_of_birth:a.date_of_birth,country:a.country,county:a.county,location:a.location,sub_location:a.sub_location,gender:a.gender,status:a.status,company_id:a.company_id,photo_url:photoUrl,created_at:a.created_at,appeals:appeals.rows}});
 }
 const b=req.body||{},f=(req.files||[]).find(x=>x.field==='photo');
 const name=clean(b.full_name,120),country=clean(b.country,80),county=clean(b.county,80),location=clean(b.location,120),subLocation=clean(b.sub_location,120),gender=clean(b.gender,40),dob=clean(b.date_of_birth,20);
 if(!name||!dob||!country||!county||!location||!subLocation||!gender||!f)return res.status(400).json({error:'Complete all required fields and attach a clear photograph.'});
 if(!['image/jpeg','image/png','image/webp'].includes(f.contentType)||!f.buffer||!validImage(f.buffer,f.contentType))return res.status(415).json({error:'Upload a genuine JPG, PNG or WEBP photograph.'});
 if(f.buffer.length>5*1024*1024)return res.status(413).json({error:'Photograph must be 5 MB or smaller.'});
 if(!validDate(dob))return res.status(400).json({error:'Enter a real date of birth that is not in the future.'});
 const approved=await db.query("SELECT application_ref,company_id FROM company_id_applications WHERE member_user_id=$1 AND status='approved' ORDER BY reviewed_at DESC NULLS LAST,created_at DESC LIMIT 1",[req.user.id]);
 if(approved.rows.length)return res.status(409).json({error:'You already have an approved Elevate ID. Use the application reference to check it or submit a correction appeal instead of creating another ID.'});
 const pending=await db.query("SELECT application_ref FROM company_id_applications WHERE member_user_id=$1 AND status='pending' ORDER BY created_at DESC LIMIT 1",[req.user.id]);
 if(pending.rows.length)return res.status(409).json({error:'You already have an ID application awaiting review. Check its status using your application reference before submitting another.'});
 let key='',companyId='';
 try{
  const ref='ELA-'+crypto.randomBytes(16).toString('hex').toUpperCase(),ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[f.contentType];
  key='company-id-applications/'+ref+'/'+crypto.randomUUID()+'.'+ext;
  await storage.put(key,f.buffer,f.contentType);
  companyId=await reserveId('application');
  const r=await db.query("INSERT INTO company_id_applications(application_ref,full_name,date_of_birth,gender,country,county,location,sub_location,phone_cipher,photo_key,company_id,status,member_user_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'',$9,$10,'pending',$11) RETURNING id,application_ref,company_id,status,created_at",[ref,name,dob||null,gender,country,county,location,subLocation,key,companyId,req.user.id]);
  await db.query("UPDATE company_id_registry SET source_record_id=$1 WHERE company_id=$2",[r.rows[0].id,companyId]);
  return res.status(201).json({application:r.rows[0],message:'Your Elevate ID has been generated and is awaiting administrator approval. You can download it after approval using your application reference.'});
 }catch(e){console.error('[company-id-apply] submission failed',e?.name||'Error',e?.message||'unknown');return res.status(503).json({error:'We could not save your application. Your existing ID records have not been changed. Please try again, or contact Elevate administration if this continues.'});}
}