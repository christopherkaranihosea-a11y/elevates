import { config, db } from 'hatchable';
export const access='user';
export const methods=['GET','POST'];
const key=async()=>{try{return await config.get('OPENROUTER_API_KEY')}catch{return null}};
const clean=(v,n=12000)=>String(v||'').trim().slice(0,n);
async function request(path,token,body){
 const r=await fetch('https://openrouter.ai/api/v1'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','HTTP-Referer':'https://elevate-system-hub.hatchable.site','X-Title':'Elevate System Hub'},body:body?JSON.stringify(body):undefined,timeout_ms:60000});
 const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error?.message||d.message||('OpenRouter returned '+r.status));return d;
}
export default async function(req,res){
 const token=await key();if(!token)return res.status(503).json({error:'AI Studio is not connected yet. The Elevate owner must add OPENROUTER_API_KEY in Hatchable Setup → Secrets.'});
 try{
  if(req.method==='GET'){
   const d=await request('/models',token),prefixes=['openai/','anthropic/','google/','deepseek/','meta-llama/','qwen/','mistralai/','x-ai/'];
   const models=(d.data||[]).filter(m=>prefixes.some(prefix=>String(m.id||'').startsWith(prefix))).filter(m=>!m.architecture?.modality||String(m.architecture.modality).includes('text')).slice(0,160).map(m=>({id:m.id,name:m.name||m.id,context_length:m.context_length||0,pricing:m.pricing||{}}));
   return res.json({models,provider:'OpenRouter',message:'Choose a model. Availability and prices depend on the provider and model.'});
  }
  const b=req.body||{},action=clean(b.action,20),model=clean(b.model,120);
  if(!['chat','image'].includes(action))return res.status(400).json({error:'Choose chat or image action.'});
  const modelParts=model.split('/');
  if(modelParts.length!==2||!modelParts.every(part=>/^[a-z0-9._:-]+$/i.test(part)))return res.status(400).json({error:'Choose a valid model from the model list.'});
  const dailyLimit=action==='image'?5:20,usage=await db.query("SELECT COUNT(*)::int AS n FROM ai_usage WHERE user_id=$1 AND action=$2 AND created_at>=date_trunc('day',now())",[req.user.id,action]);
  if(Number(usage.rows[0]?.n||0)>=dailyLimit)return res.status(429).json({error:'You have reached the daily Elevate AI '+action+' limit ('+dailyLimit+'). Please try again tomorrow.'});
  if(action==='chat'){
   const prompt=clean(b.prompt,12000);if(!prompt)return res.status(400).json({error:'Enter a prompt.'});
   await db.query('INSERT INTO ai_usage(user_id,action,model) VALUES($1,$2,$3)',[req.user.id,action,model]);
   const history=(Array.isArray(b.history)?b.history:[]).slice(-12).map(m=>({role:m.role==='assistant'?'assistant':'user',content:clean(m.content,6000)}));
   const d=await request('/chat/completions',token,{model,messages:[{role:'system',content:'You are an assistant inside Elevate System Hub. Be accurate, useful, transparent about uncertainty, and do not claim access to private Elevate data.'},...history,{role:'user',content:prompt}],max_tokens:2500});
   const message=d.choices?.[0]?.message?.content;return res.json({reply:typeof message==='string'?message:Array.isArray(message)?message.filter(x=>x.type==='text').map(x=>x.text).join('\n'):'No text response returned.',model,usage:d.usage||null});
  }
  const prompt=clean(b.prompt,3000);if(!prompt)return res.status(400).json({error:'Describe the image to create.'});
  await db.query('INSERT INTO ai_usage(user_id,action,model) VALUES($1,$2,$3)',[req.user.id,action,model]);
  const d=await request('/chat/completions',token,{model,messages:[{role:'user',content:'Create this image for the user: '+prompt}],tools:[{type:'openrouter:image_generation'}],max_tokens:500});
  const msg=d.choices?.[0]?.message||{},images=Array.isArray(msg.images)?msg.images.map(x=>x.image_url?.url||x.url).filter(Boolean):[];
  const content=Array.isArray(msg.content)?msg.content.filter(x=>x.type==='image_url').map(x=>x.image_url?.url).filter(Boolean):[];
  return res.json({images:[...images,...content],reply:typeof msg.content==='string'?msg.content:'Image generation request completed.',model,usage:d.usage||null});
 }catch(e){console.error('Elevate AI Studio error',e);return res.status(503).json({error:'AI provider request failed: '+String(e.message||e).slice(0,350)});}
}