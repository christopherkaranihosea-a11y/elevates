import { db, config } from 'hatchable';
export const access='user';
export const methods=['GET','POST'];
const clean=(v,n=300)=>String(v||'').trim().slice(0,n);
export default async function(req,res){
 const uid=req.user.id;
 if(req.method==='GET'){
  const unit=clean(req.query?.unit_code,40).toUpperCase();
  const examId=Number(req.query?.exam_id||0);
  if(req.query?.practice==='1'){
   if(!unit)return res.status(400).json({error:'Choose a unit first.'});
   const count=await db.query('SELECT COUNT(*)::int AS n FROM exam_question_bank WHERE unit_code=$1',[unit]);
   const available=Number(count.rows[0]?.n||0);
   if(available<20)return res.json({questions:[],question_count:available,needs_generation:true,required:20,message:'This unit needs at least 20 questions before a practice test can begin.'});
   const practice=await db.query('SELECT id,unit_code,unit_title,topic,question,options,difficulty FROM exam_question_bank WHERE unit_code=$1 ORDER BY random() LIMIT 50',[unit]);
   return res.json({questions:practice.rows,question_count:available});
  }
  if(examId){
   const e=await db.query("SELECT id,title,unit_code,unit_title,instructions,starts_at,ends_at,duration_minutes FROM lecturer_exams WHERE id=$1 AND published=true AND (starts_at IS NULL OR starts_at<=now()) AND (ends_at IS NULL OR ends_at>now()) AND (SELECT COUNT(*) FROM lecturer_exam_questions q WHERE q.exam_id=lecturer_exams.id)>=20",[examId]);
   if(!e.rows.length)return res.status(404).json({error:'This CAT is not available or has closed.'});
   await db.query('INSERT INTO exam_sessions(exam_id,user_id) VALUES($1,$2) ON CONFLICT(exam_id,user_id) DO NOTHING',[examId,uid]);
   const session=await db.query('SELECT started_at,submitted_at FROM exam_sessions WHERE exam_id=$1 AND user_id=$2',[examId,uid]);
   if(session.rows[0]?.submitted_at)return res.status(409).json({error:'You have already submitted this CAT.'});
   const qs=await db.query('SELECT id,question,options,marks,position FROM lecturer_exam_questions WHERE exam_id=$1 ORDER BY position,id',[examId]);
   return res.json({exam:e.rows[0],session:session.rows[0],questions:qs.rows});
  }
  const [bank,exams,history]=await Promise.all([
   db.query("SELECT unit_code,unit_title,COUNT(*)::int AS question_count FROM exam_question_bank WHERE ($1='' OR unit_code=$1) GROUP BY unit_code,unit_title ORDER BY unit_code",[unit]),
   db.query("SELECT id,title,unit_code,unit_title,instructions,starts_at,ends_at,duration_minutes FROM lecturer_exams WHERE published=true AND (starts_at IS NULL OR starts_at<=now()) AND (ends_at IS NULL OR ends_at>now()) AND (SELECT COUNT(*) FROM lecturer_exam_questions q WHERE q.exam_id=lecturer_exams.id)>=20 ORDER BY created_at DESC LIMIT 50"),
   db.query('SELECT id,unit_code,mode,score,total_marks,submitted_at FROM exam_attempts WHERE user_id=$1 ORDER BY submitted_at DESC LIMIT 20',[uid])
  ]);
  return res.json({question_banks:bank.rows,exams:exams.rows,history:history.rows});
 }
 const b=req.body||{};
 if(b.action==='generate_practice'){
  const unit=clean(b.unit_code,40).toUpperCase(),unitTitle=clean(b.unit_title,180)||unit;
  if(!unit)return res.status(400).json({error:'Choose a unit first.'});
  const count=await db.query('SELECT COUNT(*)::int AS n FROM exam_question_bank WHERE unit_code=$1',[unit]);
  if(Number(count.rows[0]?.n||0)>=20)return res.json({message:'This unit already has enough questions.',question_count:Number(count.rows[0].n)});
  let token=null;try{token=await config.get('OPENROUTER_API_KEY')}catch{}
  if(!token)return res.status(503).json({error:'This unit currently has fewer than 20 questions. The owner must connect OPENROUTER_API_KEY before Elevate can generate a larger question bank.'});
  const prompt='Create 40 high-quality university-level multiple-choice revision questions for the unit '+unit+' — '+unitTitle+'. Cover a broad range of core topics, not repeated facts. Return ONLY valid JSON object {"questions":[{"topic":"...","question":"...","options":["A...","B...","C...","D..."],"correct_answer":"exactly one option","explanation":"clear teaching explanation","difficulty":"easy|standard|challenging"}]}. Each question must have four distinct options and exactly one correct answer which must exactly match one option. Avoid ambiguous wording, false facts, duplicate questions and trick questions. Do not claim these are official past examination questions. Include foundational, application, analysis and classroom/practical questions where appropriate.';
  try{
   const rr=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+String(token),'Content-Type':'application/json','HTTP-Referer':'https://elevate-system-hub.hatchable.site','X-Title':'Elevate System Hub'},body:JSON.stringify({model:'google/gemini-2.5-flash',messages:[{role:'user',content:prompt}],response_format:{type:'json_object'},temperature:0.35,max_tokens:9000}),timeout_ms:60000});
   const rd=await rr.json().catch(()=>({}));if(!rr.ok)throw new Error(rd.error?.message||('AI provider returned '+rr.status));
   let raw=rd.choices?.[0]?.message?.content||'';if(Array.isArray(raw))raw=raw.filter(x=>x.type==='text').map(x=>x.text).join('');raw=String(raw).replace(/^\s*```(?:json)?/i,'').replace(/```\s*$/,'').trim();
   const parsed=JSON.parse(raw),items=(parsed.questions||[]).map(q=>({topic:clean(q.topic,100)||'General revision',question:clean(q.question,1200),options:Array.isArray(q.options)?q.options.slice(0,4).map(x=>clean(x,300)):[],correct_answer:clean(q.correct_answer,300),explanation:clean(q.explanation,1200),difficulty:['easy','standard','challenging'].includes(q.difficulty)?q.difficulty:'standard'})).filter(q=>q.question&&q.options.length===4&&new Set(q.options).size===4&&q.options.includes(q.correct_answer));
   if(items.length<20)throw new Error('The question generator returned fewer than 20 valid questions. Please try again.');
   let added=0;for(const q of items){const exists=await db.query('SELECT id FROM exam_question_bank WHERE unit_code=$1 AND lower(question)=lower($2) LIMIT 1',[unit,q.question]);if(exists.rows.length)continue;await db.query('INSERT INTO exam_question_bank(unit_code,unit_title,topic,question,options,correct_answer,explanation,difficulty,source) VALUES($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9)',[unit,unitTitle,q.topic,q.question,JSON.stringify(q.options),q.correct_answer,q.explanation,q.difficulty,'AI-generated draft']);added++;}
   const total=await db.query('SELECT COUNT(*)::int AS n FROM exam_question_bank WHERE unit_code=$1',[unit]);if(Number(total.rows[0]?.n||0)<20)throw new Error('The unit question bank still has fewer than 20 unique questions. Try generating again.');
   return res.json({message:'A question pack has been generated. These are supplementary AI-generated revision questions, not official past papers.',added,question_count:Number(total.rows[0].n)});
  }catch(e){console.error('Exam question generation failed',e);return res.status(503).json({error:'Could not prepare 20 or more questions: '+String(e.message||e).slice(0,260)});}
 }
 if(b.action==='create_exam'){
  const permission=await db.query('SELECT lecturer_verified FROM member_profiles WHERE user_id=$1',[uid]);
  if(!permission.rows[0]?.lecturer_verified)return res.status(403).json({error:'Lecturer access has not been verified for this account. Ask the Elevate administrator to verify your lecturer profile.'});
  const title=clean(b.title,180),unit=clean(b.unit_code,40).toUpperCase(),questions=Array.isArray(b.questions)?b.questions:[];
  const valid=questions.map((q,i)=>({question:clean(q.question,1200),options:Array.isArray(q.options)?q.options.slice(0,6).map(x=>clean(x,300)):[],correct_answer:clean(q.correct_answer,300),explanation:clean(q.explanation,1000),marks:Math.max(0.5,Math.min(100,Number(q.marks)||1)),position:i})).filter(q=>q.question&&q.options.length>=2&&q.options.includes(q.correct_answer));
  if(!title||!unit||valid.length<20||valid.length>100)return res.status(400).json({error:'A CAT must contain at least 20 valid questions and no more than 100. Add more questions before publishing.'});
  const exam=await db.query('INSERT INTO lecturer_exams(creator_user_id,title,unit_code,unit_title,instructions,starts_at,ends_at,duration_minutes,published) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id',[uid,title,unit,clean(b.unit_title,180),clean(b.instructions,1500),b.starts_at||null,b.ends_at||null,Math.max(1,Math.min(300,Number(b.duration_minutes)||30)),!!b.published]);
  for(const q of valid)await db.query('INSERT INTO lecturer_exam_questions(exam_id,question,options,correct_answer,explanation,marks,position) VALUES($1,$2,$3::jsonb,$4,$5,$6,$7)',[exam.rows[0].id,q.question,JSON.stringify(q.options),q.correct_answer,q.explanation,q.marks,q.position]);
  return res.status(201).json({exam_id:exam.rows[0].id,question_count:valid.length,message:'CAT created with '+valid.length+' questions.'});
 }
 if(b.action==='submit_practice'){
  const unit=clean(b.unit_code,40).toUpperCase();
  const ids=Array.isArray(b.answers)?b.answers:[];
  const requested=[...new Set((Array.isArray(b.answers)?b.answers:[]).map(x=>Number(x.question_id)).filter(x=>Number.isSafeInteger(x)&&x>0))].slice(0,50);
  if(requested.length<20)return res.status(400).json({error:'Every practice test must contain at least 20 questions.'});
  const qs=await db.query('SELECT id,topic,question,options,correct_answer,explanation FROM exam_question_bank WHERE unit_code=$1 AND id=ANY($2::bigint[])',[unit,requested]);
  if(qs.rows.length<20)return res.status(400).json({error:'At least 20 valid questions are required. Please start a fresh test.'});
  const answerMap=new Map(ids.map(x=>[String(x.question_id),clean(x.answer,300)]));
  let score=0;const details=[];
  for(const q of qs.rows){const answer=answerMap.get(String(q.id))||'',correct=answer.toLowerCase()===q.correct_answer.toLowerCase();if(correct)score++;details.push({question_id:q.id,topic:q.topic,question:q.question,options:q.options,answer,correct_answer:q.correct_answer,is_correct:correct,marks_awarded:correct?1:0,marks:1,explanation:q.explanation});}
  const a=await db.query("INSERT INTO exam_attempts(user_id,unit_code,title,mode,score,total_marks) VALUES($1,$2,$3,'practice',$4,$5) RETURNING id",[uid,unit,unit,score,qs.rows.length]);
  const attemptId=a.rows[0].id,percentage=Math.round(score/qs.rows.length*100),scheme={attempt_id:attemptId,unit_code:unit,title:unit+' practice examination',score,total:qs.rows.length,percentage,submitted_at:new Date().toISOString(),details};
  for(const d of details)await db.query('INSERT INTO exam_attempt_answers(attempt_id,question_id,answer,is_correct,marks_awarded) VALUES($1,$2,$3,$4,$5)',[attemptId,d.question_id,d.answer,d.is_correct,d.marks_awarded]);
  await db.query("INSERT INTO student_files(user_id,file_type,title,description,content_json,source_attempt_id) VALUES($1,'exam_result',$2,$3,$4::jsonb,$5) ON CONFLICT (user_id,source_attempt_id,file_type) WHERE source_attempt_id IS NOT NULL DO NOTHING",[uid,unit+' practice test result','Automatically marked practice examination',JSON.stringify(scheme),attemptId]);
  await db.query("INSERT INTO student_files(user_id,file_type,title,description,content_json,source_attempt_id) VALUES($1,'marking_scheme',$2,$3,$4::jsonb,$5) ON CONFLICT (user_id,source_attempt_id,file_type) WHERE source_attempt_id IS NOT NULL DO NOTHING",[uid,unit+' marking scheme','Answers, marks awarded and explanations',JSON.stringify(scheme),attemptId]);
  return res.json({attempt_id:attemptId,score,total:qs.rows.length,percentage,details,scheme,saved_to_my_files:true,message:score>=Math.ceil(qs.rows.length*.5)?'Passed this practice attempt. Keep improving.':'Keep practising. Review the explanations and try again.'});
 }
 if(b.action==='submit_cat'){
  const id=Number(b.exam_id),e=await db.query('SELECT id,unit_code,duration_minutes FROM lecturer_exams WHERE id=$1 AND published=true AND (starts_at IS NULL OR starts_at<=now()) AND (ends_at IS NULL OR ends_at>now())',[id]);
  if(!e.rows.length)return res.status(404).json({error:'This CAT is not currently open.'});
  const session=await db.query('SELECT EXTRACT(EPOCH FROM (now()-started_at))/60 AS elapsed,submitted_at FROM exam_sessions WHERE exam_id=$1 AND user_id=$2',[id,uid]);
  if(!session.rows.length||session.rows[0].submitted_at)return res.status(409).json({error:'No active CAT attempt was found, or this CAT has already been submitted.'});
  if(Number(session.rows[0].elapsed)>Number(e.rows[0].duration_minutes)+1){await db.query('UPDATE exam_sessions SET submitted_at=now() WHERE exam_id=$1 AND user_id=$2',[id,uid]);return res.status(408).json({error:'The CAT time limit has expired. Your answers can no longer be submitted.'});}
  const qs=await db.query('SELECT id,question,options,correct_answer,explanation,marks FROM lecturer_exam_questions WHERE exam_id=$1 ORDER BY position,id',[id]);
  if(qs.rows.length<20)return res.status(409).json({error:'This CAT has fewer than 20 questions and cannot be marked. Contact the lecturer.'});
  const answerMap=new Map((Array.isArray(b.answers)?b.answers:[]).map(x=>[String(x.question_id),clean(x.answer,300)]));
  let score=0,total=0;const details=[];
  for(const q of qs.rows){const answer=answerMap.get(String(q.id))||'',correct=answer.toLowerCase()===q.correct_answer.toLowerCase(),marks=Number(q.marks);total+=marks;if(correct)score+=marks;details.push({question_id:q.id,question:q.question,options:q.options,answer,correct_answer:q.correct_answer,is_correct:correct,marks_awarded:correct?marks:0,marks,explanation:q.explanation});}
  const a=await db.query("INSERT INTO exam_attempts(exam_id,user_id,unit_code,title,mode,score,total_marks) VALUES($1,$2,$3,$4,'cat',$5,$6) RETURNING id",[id,uid,e.rows[0].unit_code,'CAT '+id,score,total]);
  const attemptId=a.rows[0].id,percentage=total?Math.round(score/total*100):0,scheme={attempt_id:attemptId,unit_code:e.rows[0].unit_code,title:'CAT '+id,score,total,percentage,submitted_at:new Date().toISOString(),details};
  for(const d of details)await db.query('INSERT INTO exam_attempt_answers(attempt_id,question_id,answer,is_correct,marks_awarded) VALUES($1,$2,$3,$4,$5)',[attemptId,d.question_id,d.answer,d.is_correct,d.marks_awarded]);
  await db.query("INSERT INTO student_files(user_id,file_type,title,description,content_json,source_attempt_id) VALUES($1,'exam_result',$2,$3,$4::jsonb,$5) ON CONFLICT (user_id,source_attempt_id,file_type) WHERE source_attempt_id IS NOT NULL DO NOTHING",[uid,'CAT '+id+' result','Automatically marked lecturer CAT',JSON.stringify(scheme),attemptId]);
  await db.query("INSERT INTO student_files(user_id,file_type,title,description,content_json,source_attempt_id) VALUES($1,'marking_scheme',$2,$3,$4::jsonb,$5) ON CONFLICT (user_id,source_attempt_id,file_type) WHERE source_attempt_id IS NOT NULL DO NOTHING",[uid,e.rows[0].unit_code+' CAT marking scheme','Answers, marks awarded and explanations',JSON.stringify(scheme),attemptId]);
  await db.query('UPDATE exam_sessions SET submitted_at=now() WHERE exam_id=$1 AND user_id=$2',[id,uid]);
  return res.json({attempt_id:attemptId,score,total,percentage,details,scheme,saved_to_my_files:true,message:'Your CAT has been submitted, marked and saved to My Files.'});
 }
 return res.status(400).json({error:'Unknown examination action.'});
}
