import {db,storage} from 'hatchable';
import crypto from 'node:crypto';
export const access='user';
export const methods=['GET','POST'];
const clean=(v,n)=>String(v??'').trim().replace(/\s+/g,' ').slice(0,n);
const allowed=['full_name','date_of_birth','gender','country','county','location','sub_location'];
async function isAdmin(id){const r=await db.query('SELECT 1 FROM company_admins WHERE user_id=$1',[id]);return !!r.rows.length;}
async function reserveId(source,recordId){for(let i=0;i<100;i++){const digits=String(crypto.randomInt(0,100000000)).padStart(8,'0'),candidate='EID-'+digits.slice(0,4)+'-'+digits.slice(4);const r=await db.query("INSERT INTO company_id_registry(company_id,source,source_record_id,status) VALUES($1,$2,$3,'reserved') ON CONFLICT(company_id) DO NOTHING RETURNING company_id",[candidate,source,recordId]);if(r.rows.length)return candidate;}throw new Error('Unable to allocate a unique Elevate ID.');}
function validImage(buffer,type){const b=Buffer.from(buffer||[]);if(type==='image/jpeg')return b.length>3&&b[0]===0xff&&b[1]===0xd8&&b[2]===0xff;if(type==='image/png')return b.length>=8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));if(type==='image/webp')return b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';return false;}
function validAttachment(f){if(!f?.buffer)return false;if(f.contentType==='application/pdf')return Buffer.from(f.buffer).toString('ascii',0,5)==='%PDF-';return validImage(f.buffer,f.contentType);}
function validDate(v){if(!v)return true;if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00.000Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===v&&d.getTime()<=Date.now();}
function parseChanges(raw){let v={};try{v=typeof raw==='string'?JSON.parse(raw||'{}'):(raw||{});}catch{return null;}if(!v||typeof v!=='object'||Array.isArray(v))return null;const out={};for(const k of allowed){if(Object.prototype.hasOwnProperty.call(v,k)){const val=clean(v[k],k==='full_name'?120:k==='location'?120:80);if(val)out[k]=val;}}if(out.date_of_birth&&!validDate(out.date_of_birth))return null;return out;}
async function appealView(x){return {id:x.id,application_id:x.application_id,application_ref:x.application_ref,company_id:x.company_id,full_name:x.full_name,current_details:{full_name:x.full_name,date_of_birth:x.date_of_birth||'',gender:x.gender,country:x.country,county:x.county,location:x.location,sub_location:x.sub_location||''},issue_description:x.issue_description,requested_changes:x.requested_changes||{},attachment_url:x.attachment_key?await storage.url(x.attachment_key):'',status:x.status,admin_note:x.admin_note,correction_method:x.correction_method,submitted_at:x.submitted_at};}
export default async function(req,res){
 const me=req.user.id,admin=await isAdmin(me);
 if(req.method==='GET'){
  if(!admin)return res.status(403).json({error:'Only authorised administrators can view the appeal queue.'});
  const r=await db.query("SELECT p.*,a.application_ref,a.company_id,a.full_name,a.date_of_birth,a.gender,a.country,a.county,a.location,a.sub_location FROM company_id_appeals p JOIN company_id_applications a ON a.id=p.application_id ORDER BY CASE WHEN p.status='pending' THEN 0 ELSE 1 END,p.submitted_at DESC LIMIT 500");
  return res.json({appeals:await Promise.all(r.rows.map(appealView))});
 }
 const b=req.body||{},action=clean(b.action||b.appeal_action||(b.application_id?'submit':''),30);
 if(action==='submit'){
  const appId=Number(b.application_id),description=clean(b.issue_description,2000),changes=parseChanges(b.requested_changes),f=(req.files||[]).find(x=>x.field==='attachment');
  if(!Number.isSafeInteger(appId)||appId<1||!description||!changes)return res.status(400).json({error:'Enter your application reference and describe the mistake. Corrected fields and evidence are optional.'});
  if(f&&(!['image/jpeg','image/png','image/webp','application/pdf'].includes(f.contentType)||!validAttachment(f)||f.buffer.length>5*1024*1024))return res.status(415).json({error:'Attachment must be a genuine JPG, PNG, WEBP or PDF file no larger than 5 MB.'});
  try{
   const a=await db.query("SELECT id,company_id FROM company_id_applications WHERE id=$1 AND member_user_id=$2 AND status='approved'",[appId,me]);
   if(!a.rows.length)return res.status(404).json({error:'Only the owner of an approved Elevate ID can submit an appeal.'});
   const pending=await db.query("SELECT id FROM company_id_appeals WHERE application_id=$1 AND status='pending'",[appId]);
   if(pending.rows.length)return res.status(409).json({error:'You already have an appeal awaiting review for this ID.'});
   let key='';
   if(f){const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'}[f.contentType];key='company-id-appeals/'+a.rows[0].company_id+'/'+crypto.randomUUID()+'.'+ext;await storage.put(key,f.buffer,f.contentType);}
   const r=await db.query("INSERT INTO company_id_appeals(application_id,member_user_id,issue_description,requested_changes,attachment_key) VALUES($1,$2,$3,$4::jsonb,$5) RETURNING id,status,submitted_at",[appId,me,description,JSON.stringify(changes),key]);
   return res.status(201).json({appeal:r.rows[0],message:'Your ID correction appeal has been sent to Elevate administration.'});
  }catch(e){if(String(e?.message||'').toLowerCase().includes('unique'))return res.status(409).json({error:'An appeal is already awaiting review for this ID.'});console.error('[company-id-appeals] submit failed',e?.name||'Error',e?.message||'unknown');return res.status(503).json({error:'We could not submit the appeal. Your current ID has not been changed. Please try again.'});}
 }
 if(!admin)return res.status(403).json({error:'Only authorised administrators can process ID appeals.'});
 if(action!=='review')return res.status(400).json({error:'Unknown appeal action.'});
 const id=Number(b.id),method=clean(b.method,20),decision=clean(b.decision,20),note=clean(b.admin_note,1000);
 if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Select a valid appeal.'});
 const p=await db.query("SELECT p.*,a.company_id,a.status AS application_status FROM company_id_appeals p JOIN company_id_applications a ON a.id=p.application_id WHERE p.id=$1 AND p.status='pending'",[id]);
 if(!p.rows.length)return res.status(409).json({error:'This appeal has already been processed or cannot be found.'});
 if(p.rows[0].application_status!=='approved')return res.status(409).json({error:'This ID is no longer approved. Review the application before processing its appeal.'});
 if(decision==='reject'){
  const r=await db.query("UPDATE company_id_appeals SET status='rejected',admin_note=$1,reviewed_by=$2,reviewed_at=now() WHERE id=$3 AND status='pending' RETURNING id",[note||'Appeal not approved.',me,id]);
  if(!r.rows.length)return res.status(409).json({error:'Another administrator has already processed this appeal.'});
  return res.json({message:'Appeal rejected.'});
 }
 if(decision!=='correct'||!['manual','system'].includes(method))return res.status(400).json({error:'Choose manual correction or system-assisted correction.'});
 const requested=p.rows[0].requested_changes||{},changes=method==='system'?parseChanges(requested):parseChanges(b.corrections);
 if(!changes||!Object.keys(changes).length)return res.status(400).json({error:method==='system'?'The appeal does not contain valid proposed corrections.':'Enter at least one corrected field.'});
 const current=await db.query('SELECT id,full_name,date_of_birth,gender,country,county,location,sub_location FROM company_id_applications WHERE id=$1 AND status=\'approved\'',[p.rows[0].application_id]);
 if(!current.rows.length)return res.status(409).json({error:'The approved ID could not be found.'});
 const before=current.rows[0],merged={...before,...changes};
 if(!clean(merged.full_name,120)||!clean(merged.gender,40)||!clean(merged.country,80)||!clean(merged.county,80)||!clean(merged.location,120)||!clean(merged.sub_location,120)||!validDate(merged.date_of_birth?String(merged.date_of_birth).slice(0,10):''))return res.status(400).json({error:'Corrected identity must contain valid name, date of birth (if supplied), gender, country, county and location.'});
 const changed=Object.keys(changes).some(k=>{const prior=k==='date_of_birth'?String(before[k]??'').slice(0,10):String(before[k]??'');return String(changes[k]??'')!==prior;});
 if(!changed)return res.status(400).json({error:'No details have changed. Edit at least one field before issuing a corrected ID.'});
 let fresh;
 try{fresh=await reserveId('correction',before.id);}catch(e){console.error('[company-id-appeals] ID reservation failed',e?.message||'unknown');return res.status(503).json({error:'A new Elevate ID could not be reserved. No existing details were changed.'});}
 const result=await db.query("WITH eligible AS (SELECT p.id AS appeal_id,p.application_id,a.company_id AS old_id FROM company_id_appeals p JOIN company_id_applications a ON a.id=p.application_id WHERE p.id=$1 AND p.status='pending' AND a.status='approved' FOR UPDATE OF p,a), updated_app AS (UPDATE company_id_applications SET full_name=$2,date_of_birth=$3,gender=$4,country=$5,county=$6,location=$7,sub_location=$8,company_id=$9,reviewed_by=$10,reviewed_at=now() WHERE id=(SELECT application_id FROM eligible) AND status='approved' RETURNING id,company_id), updated_portal AS (UPDATE company_portal_members m SET company_id=$9,full_name=$2 FROM eligible e,updated_app u WHERE m.application_id=e.application_id RETURNING m.id), updated_records AS (UPDATE company_member_records r SET company_id=$9,full_name=$2,updated_at=now() FROM eligible e WHERE r.company_id=e.old_id RETURNING r.id), updated_appeal AS (UPDATE company_id_appeals SET status='corrected',correction_method=$11,admin_note=$12,reviewed_by=$10,reviewed_at=now(),corrected_at=now() WHERE id=(SELECT appeal_id FROM eligible) AND EXISTS(SELECT 1 FROM updated_app) RETURNING id), retired_old AS (UPDATE company_id_registry SET status='retired' WHERE company_id=(SELECT old_id FROM eligible) RETURNING company_id) UPDATE company_id_registry SET status='active',source_record_id=(SELECT id FROM updated_app) WHERE company_id=$9 AND EXISTS(SELECT 1 FROM updated_appeal) RETURNING company_id",[id,merged.full_name,merged.date_of_birth||null,merged.gender,merged.country,merged.county,merged.location,merged.sub_location,fresh,me,method,note]);
 if(!result.rows.length){await db.query("UPDATE company_id_registry SET status='void' WHERE company_id=$1",[fresh]);return res.status(409).json({error:'This appeal was processed by another administrator or the ID is no longer approved. Refresh the queue.'});}
 return res.json({message:'Correction completed. A new Elevate ID has been issued and linked portal records have been updated.',company_id:result.rows[0].company_id});
}