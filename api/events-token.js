import { db, events } from 'hatchable';
export const access='user';
export const methods=['GET'];
export default async function(req,res){
 const me=req.user.id;
 const channels=['user:'+me];
 const groups=await db.query('SELECT group_id FROM chat_group_members WHERE member_id=$1',[me]);
 for(const row of groups.rows)channels.push('group:'+row.group_id);
 return res.json(await events.grant(channels));
}