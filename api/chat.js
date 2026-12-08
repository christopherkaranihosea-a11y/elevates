import {db,events,storage} from 'hatchable';
export const access='user';
export const methods=['GET','POST'];
const clean=(v,n)=>String(v||'').trim().slice(0,n);
async function profile(id){const r=await db.query('SELECT user_id,display_name,account_code FROM member_profiles WHERE user_id=$1',[id]);return r.rows[0]||null;}
async function price(){const r=await db.query("SELECT credits FROM service_prices WHERE service='chat_message'");return Number(r.rows[0]?.credits||1);}
async function chargeAndInsert(sql,params,me,cost){
 const r=await db.query(sql,[cost,me,...params]);
 if(r.rows.length)return r.rows[0];
 const w=await db.query('SELECT sms_credits FROM service_wallets WHERE user_id=$1',[me]);
 return {__error:'Insufficient Elevate chat credits. Buy SMS credits in Services before sending.',balance:Number(w.rows[0]?.sms_credits||0)};
}
export default async function(req,res){
 const me=req.user.id;
 await db.query('INSERT INTO service_wallets(user_id) VALUES($1) ON CONFLICT DO NOTHING',[me]);
 if(req.method==='GET'){
  const action=clean(req.query?.action,30)||'overview';
  if(action==='members'){const q=clean(req.query?.q,60);const r=await db.query("SELECT user_id,display_name,account_code FROM member_profiles WHERE user_id<>$1 AND ($2='' OR display_name ILIKE '%'||$2||'%' OR account_code ILIKE '%'||$2||'%') ORDER BY display_name LIMIT 30",[me,q]);return res.json({members:r.rows});}
  if(action==='direct'){const other=clean(req.query?.user_id,200);if(!other||other===me)return res.status(400).json({error:'Choose another member.'});const a=me<other?me:other,b=me<other?other:me;const t=await db.query('SELECT id FROM direct_threads WHERE user_a=$1 AND user_b=$2',[a,b]);if(!t.rows.length)return res.json({messages:[]});const r=await db.query('SELECT m.id,m.sender_user_id,m.body,m.created_at,p.display_name AS sender_name FROM direct_messages m LEFT JOIN member_profiles p ON p.user_id=m.sender_user_id WHERE m.thread_id=$1 ORDER BY m.id DESC LIMIT 100',[t.rows[0].id]);return res.json({messages:r.rows.reverse()});}
  if(action==='group'){const id=Number(req.query?.group_id);if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Choose a group.'});const member=await db.query('SELECT role FROM chat_group_members WHERE group_id=$1 AND member_id=$2',[id,me]);if(!member.rows.length)return res.status(403).json({error:'You must join this group before reading its messages.'});const [r,g]=await Promise.all([db.query('SELECT m.id,m.sender_user_id,m.body,m.created_at,p.display_name AS sender_name FROM chat_group_messages m LEFT JOIN member_profiles p ON p.user_id=m.sender_user_id WHERE m.group_id=$1 ORDER BY m.id DESC LIMIT 100',[id]),db.query('SELECT id,name,description,privacy,photo_key FROM chat_groups WHERE id=$1',[id])]);let group=g.rows[0];if(group?.photo_key)group.photo_url=await storage.url(group.photo_key);return res.json({messages:r.rows.reverse(),group:{...group,role:member.rows[0].role}});}
  const [threads,groups,publicGroups]=await Promise.all([
   db.query("SELECT t.id,CASE WHEN t.user_a=$1 THEN t.user_b ELSE t.user_a END AS other_user_id,p.display_name AS other_name,(SELECT body FROM direct_messages WHERE thread_id=t.id ORDER BY id DESC LIMIT 1) AS last_message,(SELECT created_at FROM direct_messages WHERE thread_id=t.id ORDER BY id DESC LIMIT 1) AS last_at FROM direct_threads t JOIN member_profiles p ON p.user_id=CASE WHEN t.user_a=$1 THEN t.user_b ELSE t.user_a END WHERE t.user_a=$1 OR t.user_b=$1 ORDER BY last_at DESC NULLS LAST",[me]),
   db.query("SELECT g.id,g.name,g.description,g.privacy,g.created_by,g.photo_key,gm.role,(SELECT count(*)::int FROM chat_group_members WHERE group_id=g.id) AS member_count,(SELECT body FROM chat_group_messages WHERE group_id=g.id ORDER BY id DESC LIMIT 1) AS last_message FROM chat_groups g JOIN chat_group_members gm ON gm.group_id=g.id WHERE gm.member_id=$1 ORDER BY g.created_at DESC",[me]),
   db.query("SELECT g.id,g.name,g.description,g.privacy,g.photo_key,(SELECT count(*)::int FROM chat_group_members WHERE group_id=g.id) AS member_count FROM chat_groups g WHERE g.privacy='public' AND NOT EXISTS(SELECT 1 FROM chat_group_members gm WHERE gm.group_id=g.id AND gm.member_id=$1) ORDER BY g.created_at DESC LIMIT 50",[me])
  ]);
  const decorate=async rows=>Promise.all(rows.map(async g=>({...g,photo_url:g.photo_key?await storage.url(g.photo_key):''})));
  return res.json({threads:threads.rows,groups:await decorate(groups.rows),public_groups:await decorate(publicGroups.rows)});
 }
 const b=req.body||{},action=clean(b.action,30),cost=await price();
 if(action==='direct_send'){
  const other=clean(b.to_user_id,200),body=clean(b.body,4000);if(!other||other===me||!body)return res.status(400).json({error:'Choose a member and enter a message.'});
  if(!await profile(other))return res.status(404).json({error:'Member not found.'});
  const a=me<other?me:other,bb=me<other?other:me;
  const t=await db.query('INSERT INTO direct_threads(user_a,user_b) VALUES($1,$2) ON CONFLICT(user_a,user_b) DO UPDATE SET user_a=EXCLUDED.user_a RETURNING id',[a,bb]);
  const m=await chargeAndInsert('WITH debit AS (UPDATE service_wallets SET sms_credits=sms_credits-$1,updated_at=now() WHERE user_id=$2 AND sms_credits >= $1 RETURNING user_id), msg AS (INSERT INTO direct_messages(thread_id,sender_user_id,body) SELECT $3,$2,$4 FROM debit RETURNING id,created_at) SELECT msg.id,msg.created_at FROM msg',[t.rows[0].id,body],me,cost);
  if(m.__error)return res.status(402).json({error:m.__error,balance:m.balance});
  await db.query("INSERT INTO service_transactions(user_id,service,credit_type,amount,kind,reference) VALUES($1,'chat_message','sms',$2,'usage',$3)",[me,cost,'Direct message']);
  const sender=await profile(me);await db.query("SELECT elevate_add_notifications(ARRAY[$1]::text[],$2,'message','New private message',$3,'chat',$4)",[other,me,(sender?.display_name||'A member')+' sent you a message.','direct:'+m.id]);
  await events.publish('user:'+me,'direct_message',{from:me});await events.publish('user:'+other,'direct_message',{from:me});
  return res.status(201).json({message:{...m,sender_user_id:me,body,sender_name:(await profile(me))?.display_name},credits_charged:cost});
 }
 if(action==='group_create'){
  const name=clean(b.name,80),description=clean(b.description,500),privacy=b.privacy==='private'?'private':'public';if(!name)return res.status(400).json({error:'Enter a group name.'});
  const g=await db.query('INSERT INTO chat_groups(name,description,privacy,created_by) VALUES($1,$2,$3,$4) RETURNING id,name,description,privacy,created_by',[name,description,privacy,me]);await db.query("INSERT INTO chat_group_members(group_id,member_id,role) VALUES($1,$2,'owner')",[g.rows[0].id,me]);return res.status(201).json({group:{...g.rows[0],role:'owner',member_count:1}});
 }
 if(action==='group_join'){const id=Number(b.group_id);if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Invalid group.'});const g=await db.query("SELECT id FROM chat_groups WHERE id=$1 AND privacy='public'",[id]);if(!g.rows.length)return res.status(404).json({error:'Public group not found.'});await db.query('INSERT INTO chat_group_members(group_id,member_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[id,me]);return res.json({joined:true});}
 if(action==='group_invite'){const id=Number(b.group_id),code=clean(b.account_code,30).toUpperCase();const owner=await db.query("SELECT 1 FROM chat_group_members WHERE group_id=$1 AND member_id=$2 AND role IN ('owner','admin')",[id,me]);if(!owner.rows.length)return res.status(403).json({error:'Only group admins can invite members.'});const target=await db.query('SELECT user_id FROM member_profiles WHERE upper(account_code)=$1',[code]);if(!target.rows.length)return res.status(404).json({error:'No member has that account code.'});await db.query('INSERT INTO chat_group_members(group_id,member_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[id,target.rows[0].user_id]);return res.json({invited:true});}
 if(action==='group_send'){
  const id=Number(b.group_id),body=clean(b.body,4000);if(!Number.isSafeInteger(id)||id<1||!body)return res.status(400).json({error:'Choose a group and enter a message.'});
  const member=await db.query('SELECT 1 FROM chat_group_members WHERE group_id=$1 AND member_id=$2',[id,me]);if(!member.rows.length)return res.status(403).json({error:'Join this group before sending messages.'});
  const m=await chargeAndInsert('WITH debit AS (UPDATE service_wallets SET sms_credits=sms_credits-$1,updated_at=now() WHERE user_id=$2 AND sms_credits >= $1 RETURNING user_id), msg AS (INSERT INTO chat_group_messages(group_id,sender_user_id,body) SELECT $3,$2,$4 FROM debit RETURNING id,created_at) SELECT msg.id,msg.created_at FROM msg',[id,body],me,cost);
  if(m.__error)return res.status(402).json({error:m.__error,balance:m.balance});
  await db.query("INSERT INTO service_transactions(user_id,service,credit_type,amount,kind,reference) VALUES($1,'chat_message','sms',$2,'usage',$3)",[me,cost,'Group message '+id]);
  const sender=await profile(me),group=await db.query('SELECT name FROM chat_groups WHERE id=$1',[id]);await db.query("SELECT elevate_add_notifications(ARRAY(SELECT member_id FROM chat_group_members WHERE group_id=$1 AND member_id<>$2),$2,'group_message','New group message',$3,'chat',$4)",[id,me,(sender?.display_name||'A member')+' posted in '+(group.rows[0]?.name||'your group')+'.','group:'+id+':message:'+m.id]);
  await events.publish('group:'+id,'group_message',{id:m.id});return res.status(201).json({message:{...m,sender_user_id:me,body,sender_name:(await profile(me))?.display_name},credits_charged:cost});
 }
 return res.status(400).json({error:'Unknown chat action.'});
}