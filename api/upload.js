import { storage } from 'hatchable';
import crypto from 'node:crypto';
export const access='user';
export const methods=['POST'];
export default async function(req,res) {
 const f=(req.files||[]).find(x=>x.field==='file');
 if(!f)return res.status(400).json({error:'Choose a photo or video to upload.'});
 const imageTypes=new Set(['image/jpeg','image/png','image/webp','image/gif']);
 const videoTypes=new Set(['video/mp4','video/webm','video/quicktime']);
 const isImage=imageTypes.has(f.contentType),isVideo=videoTypes.has(f.contentType);
 if(!isImage&&!isVideo)return res.status(415).json({error:'Use JPG, PNG, WEBP or GIF photos, or MP4, WEBM or MOV videos.'});
 const limit=isVideo?40*1024*1024:8*1024*1024;
 if(f.buffer.length>limit)return res.status(413).json({error:isVideo?'Video must be 40 MB or smaller.':'Photo must be 8 MB or smaller.'});
 const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'})[f.contentType];
 const kind=isVideo?'video':'image';
 const key=(isVideo?'post-videos/':'post-images/')+req.user.id+'/'+crypto.randomUUID()+'.'+ext;
 const url=await storage.put(key,f.buffer,f.contentType);
 res.json({key,url,kind,content_type:f.contentType});
}