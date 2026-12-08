import {db,storage} from 'hatchable';
import crypto from 'node:crypto';
export const access='user';
export const methods=['POST'];
export default async function(req,res){
 const me=req.user.id,id=Number(req.body?.group_id),f=(req.files||[]).find(x=>x.field==='file');
 if(!Number.isSafeInteger(id)||id<1||!f)return res.status(400).json({error:'Choose a group and a photo.'});
 const role=await db.query("SELECT role FROM chat_group_members WHERE group_id=$1 AND member_id=$2",[id,me]);
 if(!role.rows.length||!['owner','admin'].includes(role.rows[0].role))return res.status(403).json({error:'Only group admins can change the group photo.'});
 if(!['image/jpeg','image/png','image/webp'].includes(f.contentType))return res.status(415).json({error:'Use a JPG, PNG or WEBP image.'});
 if(f.buffer.length>5*1024*1024)return res.status(413).json({error:'Group photo must be 5 MB or smaller.'});
 const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[f.contentType],key='group-photos/'+id+'/'+crypto.randomUUID()+'.'+ext;
 await storage.put(key,f.buffer,f.contentType);
 await db.query('UPDATE chat_groups SET photo_key=$1 WHERE id=$2',[key,id]);
 return res.json({photo_url:await storage.url(key)});
}