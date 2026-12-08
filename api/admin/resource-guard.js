import { db } from 'hatchable';
export const access='admin';
export const methods=['GET','POST'];
const tables=[
 ['Members','member_profiles','Member accounts'],
 ['Community posts','posts','User-created posts; never auto-deleted'],
 ['Comments','comments','User-created comments; never auto-deleted'],
 ['Conferences','conferences','Conference records; never auto-deleted'],
 ['Chat groups','chat_groups','Group records; never auto-deleted'],
 ['Group messages','chat_group_messages','Messages; never auto-deleted'],
 ['Student uploads','student_resources','PDF and image metadata; files are not included in this count'],
 ['My Files','student_files','Personal file metadata; files are not included in this count'],
 ['Lecturer CATs','lecturer_exams','Exam records; never auto-deleted'],
 ['Exam attempts','exam_attempts','Student results; never auto-deleted'],
 ['Search cache','search_cache','Temporary cached search results; safe to expire'],
 ['Search activity','search_usage','Hashed request counters; short-lived operational data'],
 ['AI activity','ai_usage','AI request counters; short-lived operational data']
];
async function report(){
 const metrics=[];
 for(const [label,table,detail] of tables){
  try{const r=await db.query('SELECT COUNT(*)::bigint AS n FROM '+table);metrics.push({label,table,count:Number(r.rows[0]?.n||0),detail,available:true});}
  catch(e){metrics.push({label,table,count:null,detail,available:false});}
 }
 const totals=metrics.filter(x=>x.available).reduce((a,x)=>a+x.count,0);
 return {generated_at:new Date().toISOString(),metrics,tracked_rows:totals,important:'These are application database row counts, not Hatchable billing meters or storage byte totals. Hatchable platform usage must be checked in the account usage dashboard.'};
}
export default async function(req,res){
 if(req.method==='GET'){
  const d=await report();
  if(req.query?.format==='csv'){
   const rows=[['Elevate Resource Report','Value','Notes'],['Generated at',d.generated_at,''],['Tracked application rows',d.tracked_rows,'Not the provider billing meter'],...d.metrics.map(x=>[x.label,x.available?x.count:'Not available',x.detail])];
   const csv=rows.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
   return res.json({filename:'elevate-resource-report-'+new Date().toISOString().slice(0,10)+'.csv',csv,notice:d.important});
  }
  return res.json(d);
 }
 const r=await Promise.all([
  db.query('DELETE FROM search_cache WHERE expires_at<=now()'),
  db.query("DELETE FROM search_usage WHERE created_at<now()-interval '30 days'"),
  db.query("DELETE FROM ai_usage WHERE created_at<now()-interval '90 days'")
 ]);
 return res.json({cleaned:{expired_search_cache:r[0].rowCount??null,old_search_activity:r[1].rowCount??null,old_ai_activity:r[2].rowCount??null},preserved:'Member accounts, posts, comments, messages, uploaded files, student resources, wallet records, CATs and examination results were not touched.'});
}