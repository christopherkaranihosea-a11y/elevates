import { db } from 'hatchable';
export const access='scheduler';
export const methods=['POST'];
export default async function(req,res){
 const cache=await db.query('DELETE FROM search_cache WHERE expires_at<=now()');
 const searches=await db.query("DELETE FROM search_usage WHERE created_at<now()-interval '30 days'");
 const ai=await db.query("DELETE FROM ai_usage WHERE created_at<now()-interval '90 days'");
 return res.json({ok:true,cleaned:{expired_search_cache:cache.rowCount??null,search_activity_older_than_30_days:searches.rowCount??null,ai_activity_older_than_90_days:ai.rowCount??null},preserved_user_content:true});
}