import {ai} from 'hatchable';
export const access='user';
export const methods=['POST'];
export default async function(req,res){
 const prompt=String(req.body?.prompt||'').trim();
 if(!prompt||prompt.length>1200)return res.status(400).json({error:'Describe the image you want (up to 1,200 characters).'});
 try{
  const result=await ai.generateImage({prompt,aspect:'1:1',userId:req.user.id,purpose:'elevate-assistant-image'});
  const item=result.images?.[0];
  if(!item?.data||!item?.mimeType)return res.status(502).json({error:'The image provider returned no image. Please try a different description.'});
  const bytes=item.data instanceof Uint8Array?item.data:new Uint8Array(item.data);
  let binary='';
  for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
  const dataUrl='data:'+item.mimeType+';base64,'+btoa(binary);
  return res.json({image_url:dataUrl,mime_type:item.mimeType,message:'Image generated successfully.'});
 }catch(e){
  console.error('Elevate image generation error',e);
  const detail=String(e?.message||'').toLowerCase();
  if(detail.includes('429')||detail.includes('quota')||detail.includes('resource_exhausted'))return res.status(503).json({error:'Failed: Google AI image-generation quota is currently exhausted. The owner must review Google AI Studio rate limits or billing, wait for the quota reset, or connect another supported image provider.'});
  if(detail.includes('setup_required')||detail.includes('api key')||detail.includes('credit'))return res.status(503).json({error:'Image generation needs an AI provider connection or available AI credits. Please ask the owner to configure Hatchable AI Setup.'});
  return res.status(503).json({error:'Image generation failed. Try again with a shorter or different prompt.'});
 }
}