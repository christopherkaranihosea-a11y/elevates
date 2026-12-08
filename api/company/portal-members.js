import {db} from 'hatchable';
import crypto from 'node:crypto';
export const access='user';
export const methods=['GET'];
const wc=crypto.webcrypto;
const encoder=new TextEncoder();
async function key(){const s=process.env.MEMBER_RECORDS_ENCRYPTION_KEY||'';if(s.length<32)return null;return wc.subtle.importKey('raw',await wc.subtle.digest('SHA-256',encoder.encode(s)),'AES-GCM',false,['decrypt']);}
async function dec(v){const k=await key();if(!k||!v)return 'Protected';try{const [iv,tag,data]=v.split('.'),cipher=Buffer.concat([Buffer.from(data,'base64'),Buffer.from(tag,'base64')]);return new TextDecoder().decode(await wc.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(iv,'base64'),tagLength:128},k,cipher));}catch{return 'Protected';}}
export default async function(req,res){
 const a=await db.query('SELECT 1 FROM company_admins WHERE user_id=$1',[req.user.id]);if(!a.rows.length)return res.status(403).json({error:'Only authorised Company Desk administrators can view portal members.'});
 const r=await db.query('SELECT company_id,full_name,phone_cipher,status,created_at,last_login_at FROM company_portal_members ORDER BY created_at DESC LIMIT 500');
 return res.json({members:await Promise.all(r.rows.map(async x=>({company_id:x.company_id,full_name:x.full_name,phone_number:await dec(x.phone_cipher),status:x.status,created_at:x.created_at,last_login_at:x.last_login_at})))});
}