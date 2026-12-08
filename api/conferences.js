import { db } from 'hatchable';
export const access='user'; export const methods=['GET','POST'];
export default async function(req,res){
 if(req.method==='POST'){
  const b=req.body||{},title=String(b.title||'').trim(),description=String(b.description||'').trim().slice(0,3000),venue=String(b.venue||'Online').trim().slice(0,120),date=new Date(b.starts_at);
  if(!title||title.length>160||!Number.isFinite(date.getTime())||date.getTime()<Date.now()-60000)return res.status(400).json({error:'Enter a title and a future date/time.'});
  const n=await db.query('SELECT display_name FROM member_profiles WHERE user_id=$1',[req.user.id]);
  const host=n.rows[0]?.display_name||'Member';
  const room='ElevateClass'+crypto.randomUUID().replace(/-/g,'');
  const link=String(b.meeting_link||'').trim();
  let meetingUrl;try{meetingUrl=new URL(link)}catch(e){return res.status(400).json({error:'Enter a valid Google Meet or Zoom meeting link.'})}
  const hostName=meetingUrl.hostname.toLowerCase();
  if(meetingUrl.protocol!=='https:'||!(hostName==='meet.google.com'||hostName==='zoom.us'||hostName.endsWith('.zoom.us')))return res.status(400).json({error:'For now, use a secure Google Meet (meet.google.com) or Zoom (zoom.us) link.'});
  const r=await db.query('INSERT INTO conferences(host_user_id,host_name,title,description,starts_at,venue,meeting_link,room_name) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,title,description,starts_at,venue,meeting_link,room_name,host_name',[req.user.id,host,title,description,date.toISOString(),venue,link,room]);
  await db.query("SELECT elevate_add_notifications(ARRAY(SELECT user_id FROM member_profiles WHERE user_id<>$1),$1,'conference','New Elevate conference',$2,'conferences',$3)",[req.user.id,title,'conference:'+r.rows[0].id]);
  return res.status(201).json({conference:r.rows[0]});
 }
 const r=await db.query('SELECT c.id,c.host_user_id,c.host_name,c.title,c.description,c.starts_at,c.venue,c.meeting_link,c.room_name,COUNT(a.user_id)::int AS attendee_count,(COALESCE(BOOL_OR(a.user_id=$1),false) OR c.host_user_id=$1) AS attending FROM conferences c LEFT JOIN conference_attendees a ON a.conference_id=c.id GROUP BY c.id ORDER BY c.starts_at ASC LIMIT 60',[req.user.id]); res.json({conferences:r.rows});
}