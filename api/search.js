import { db } from 'hatchable';
import crypto from 'node:crypto';
export const access='public';
export const methods=['GET'];
const clean=(v,n=240)=>String(v||'').trim().slice(0,n);
async function json(url){
 const r=await fetch(url,{headers:{'Accept':'application/json','User-Agent':'ElevateSystemHub/1.1 (public academic discovery portal)'},timeout_ms:14000});
 if(!r.ok)throw new Error('Source returned '+r.status);
 return r.json();
}
const stripHtml=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/\\s+/g,' ').trim();
export default async function(req,res){
 const q=clean(req.query?.q,240),type=clean(req.query?.type||'all',20);
 if(!q)return res.status(400).json({error:'Enter something to search.'});
 if(!['all','web','books','academic','images'].includes(type))return res.status(400).json({error:'Unknown search category.'});
 const cacheKey=crypto.createHash('sha256').update('public-index-v2|'+type+'|'+q.toLowerCase()).digest('hex');
 const cached=await db.query('SELECT results_json FROM search_cache WHERE cache_key=$1 AND expires_at>now()',[cacheKey]);
 if(cached.rows.length)return res.json({...cached.rows[0].results_json,cached:true});
 const ip=String(req.headers?.['x-forwarded-for']||req.headers?.['X-Forwarded-For']||req.ip||'unknown').split(',')[0].trim();
 const ipHash=crypto.createHash('sha256').update(ip).digest('hex');
 const usage=await db.query("SELECT COUNT(*)::int AS n FROM search_usage WHERE ip_hash=$1 AND created_at>=date_trunc('day',now())",[ipHash]);
 if(Number(usage.rows[0]?.n||0)>=100)return res.status(429).json({error:'This connection has reached its daily search allowance. Please try again tomorrow.'});
 await db.query('INSERT INTO search_usage(ip_hash) VALUES($1)',[ipHash]);
 const jobs={};
 if(type==='all'||type==='web'){
  jobs.wikipedia=json('https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch='+encodeURIComponent(q)+'&srlimit=10&format=json&origin=*').then(d=>(d.query?.search||[]).map(x=>({title:x.title,url:'https://en.wikipedia.org/?curid='+x.pageid,description:stripHtml(x.snippet),source:'Wikipedia'}))).catch(e=>({error:e.message,items:[]}));
  jobs.archive=json('https://archive.org/advancedsearch.php?q='+encodeURIComponent(q)+'&fl[]=identifier,title,creator,year&rows=10&page=1&output=json').then(d=>(d.response?.docs||[]).map(x=>({title:x.title||x.identifier,url:'https://archive.org/details/'+encodeURIComponent(x.identifier),description:[x.creator,x.year].filter(Boolean).join(' · '),source:'Internet Archive'}))).catch(e=>({error:e.message,items:[]}));
  jobs.openalex=json('https://api.openalex.org/works?search='+encodeURIComponent(q)+'&per-page=8&select=id,doi,title,publication_year,authorships,primary_location').then(d=>(d.results||[]).map(x=>({title:x.title||'Untitled research',url:x.doi||x.id,description:'Scholarly work · '+(x.publication_year||'Year not listed'),source:'OpenAlex'}))).catch(e=>({error:e.message,items:[]}));
 }
 if(type==='all'||type==='books'){
  jobs.openLibrary=json('https://openlibrary.org/search.json?q='+encodeURIComponent(q)+'&fields=key,title,author_name,first_publish_year,cover_i,edition_count,has_fulltext,public_scan_b,ia&limit=12').then(d=>(d.docs||[]).map(x=>({id:x.key,title:x.title||'Untitled',authors:x.author_name||[],year:x.first_publish_year||'',editions:x.edition_count||0,cover:x.cover_i?'https://covers.openlibrary.org/b/id/'+x.cover_i+'-M.jpg':'',fullText:!!x.public_scan_b,hasFullText:!!x.has_fulltext,archiveId:Array.isArray(x.ia)?x.ia[0]:'',url:'https://openlibrary.org'+x.key,source:'Open Library'}))).catch(e=>({error:e.message,items:[]}));
  jobs.archiveBooks=json('https://archive.org/advancedsearch.php?q='+encodeURIComponent('title:('+q+') AND mediatype:texts')+'&fl[]=identifier,title,creator,year&rows=10&page=1&output=json').then(d=>(d.response?.docs||[]).map(x=>({id:x.identifier,title:x.title||x.identifier,authors:Array.isArray(x.creator)?x.creator:[x.creator].filter(Boolean),year:x.year||'',editions:0,cover:'',fullText:true,hasFullText:true,archiveId:x.identifier,url:'https://archive.org/details/'+encodeURIComponent(x.identifier),source:'Internet Archive'}))).catch(e=>({error:e.message,items:[]}));
 }
 if(type==='all'||type==='academic'){
  jobs.crossref=json('https://api.crossref.org/works?query='+encodeURIComponent(q)+'&rows=10&select=DOI,title,author,published,container-title,type,URL,is-referenced-by-count').then(d=>(d.message?.items||[]).map(x=>({title:(x.title||['Untitled'])[0],authors:(x.author||[]).slice(0,4).map(a=>[a.given,a.family].filter(Boolean).join(' ')),year:x.published?.['date-parts']?.[0]?.[0]||'',journal:(x['container-title']||[])[0]||'',doi:x.DOI||'',url:x.URL||'',citations:x['is-referenced-by-count']||0,source:'Crossref'}))).catch(e=>({error:e.message,items:[]}));
  jobs.openalexAcademic=json('https://api.openalex.org/works?search='+encodeURIComponent(q)+'&per-page=10&select=id,doi,title,publication_year,authorships,primary_location,cited_by_count').then(d=>(d.results||[]).map(x=>({title:x.title||'Untitled',authors:(x.authorships||[]).slice(0,4).map(a=>a.author?.display_name).filter(Boolean),year:x.publication_year||'',journal:x.primary_location?.source?.display_name||'',doi:x.doi||'',url:x.doi||x.id,citations:x.cited_by_count||0,source:'OpenAlex'}))).catch(e=>({error:e.message,items:[]}));
 }
 if(type==='images'){
  jobs.wikimedia=json('https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch='+encodeURIComponent(q)+'&gsrnamespace=6&gsrlimit=12&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640&format=json&origin=*').then(d=>Object.values(d.query?.pages||{}).map(x=>{const i=x.imageinfo?.[0]||{};return {title:x.title||'Wikimedia image',url:i.descriptionurl||i.url||'',thumbnail:i.thumburl||i.url||'',source:'Wikimedia Commons',description:stripHtml(i.extmetadata?.ImageDescription?.value||'')+' '+stripHtml(i.extmetadata?.LicenseShortName?.value||'')};})).catch(e=>({error:e.message,items:[]}));
 }
 const keys=Object.keys(jobs),vals=await Promise.all(keys.map(k=>jobs[k]));
 const out={query:q,type,web:[],books:[],academic:[],images:[],providers:[],notice:'Elevate Search now uses public search indexes and catalogues. No owner API key or manual provider connection is required for these search results. Book access and image licences remain controlled by their original sources.'};
 keys.forEach((k,i)=>{const v=vals[i],items=Array.isArray(v)?v:[];if(k==='wikipedia'||k==='archive'||k==='openalex')out.web.push(...items);else if(k==='openLibrary'||k==='archiveBooks')out.books.push(...items);else if(k==='crossref'||k==='openalexAcademic')out.academic.push(...items);else if(k==='wikimedia')out.images=items;if(v?.error)out.providers.push({name:k,error:v.error});else out.providers.push({name:k,available:true});});
 await db.query('INSERT INTO search_cache(cache_key,results_json,expires_at) VALUES($1,$2::jsonb,$3) ON CONFLICT(cache_key) DO UPDATE SET results_json=EXCLUDED.results_json,expires_at=EXCLUDED.expires_at',[cacheKey,JSON.stringify(out),new Date(Date.now()+3600000)]);
 return res.json(out);
}