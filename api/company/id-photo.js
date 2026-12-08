import {db,storage} from 'hatchable';
import crypto from 'node:crypto';
export const access='user';
export const methods=['POST'];
function validImage(buffer,type){const b=Buffer.from(buffer||[]);if(type==='image/jpeg')return b.length>3&&b[0]===0xff&&b[1]===0xd8&&b[2]===0xff;if(type==='image/png')return b.length>=8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));if(type==='image/webp')return b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';return false;}
export default async function(req,res){
 const me=req.user.id;
 const a=await db.query('SELECT 1 FROM company_admins WHERE user_id=$1',[me]);
 if(!a.rows.length)return res.status(403).json({error:'Only authorised Company Desk administrators can upload ID photos.'});
 const recordId=Number(req.body?.record_id),f=(req.files||[]).find(x=>x.field==='file');
 if(!Number.isSafeInteger(recordId)||recordId<1||!f)return res.status(400).json({error:'Choose a member record and a photo.'});
 const rec=await db.query('SELECT id,account_code FROM company_member_records WHERE id=$1',[recordId]);
 if(!rec.rows.length)return res.status(404).json({error:'Member record not found.'});
 if(!['image/jpeg','image/png','image/webp'].includes(f.contentType)||!validImage(f.buffer,f.contentType))return res.status(415).json({error:'Use a genuine JPG, PNG or WEBP photograph.'});
 if(f.buffer.length>5*1024*1024)return res.status(413).json({error:'ID photograph must be 5 MB or smaller.'});
 const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[f.contentType];
 const key='company-id-photos/'+rec.rows[0].account_code+'/'+crypto.randomUUID()+'.'+ext;
 await storage.put(key,f.buffer,f.contentType);
 await db.query('UPDATE company_member_records SET photo_key=$1,updated_at=now() WHERE id=$2',[key,recordId]);
 return res.json({photo_url:await storage.url(key),message:'Member photograph saved.'});
}