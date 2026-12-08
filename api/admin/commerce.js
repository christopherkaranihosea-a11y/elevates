import {db,admin} from 'hatchable';
export const access='admin';
export const methods=['GET','POST'];
const clean=(v,n)=>String(v??'').trim().slice(0,n);
export default async function(req,res){
 const owner=await admin.profile(req);if(!owner||owner.handle!=='christopherkaranihosea')return res.status(403).json({error:'Owner access only.'});
 if(req.method==='GET'){
  const [packages,bundles,orders,products]=await Promise.all([
   db.query("SELECT * FROM service_credit_packages ORDER BY id DESC"),
   db.query("SELECT * FROM telco_bundle_catalog ORDER BY id DESC"),
   db.query("SELECT o.*,c.name,c.category FROM telco_bundle_orders o JOIN telco_bundle_catalog c ON c.id=o.catalog_id ORDER BY o.id DESC LIMIT 100"),
   db.query("SELECT id,title,price_kes,stock,status,seller_user_id FROM marketplace_products ORDER BY id DESC LIMIT 100")
  ]);
  return res.json({credit_packages:packages.rows,bundles:bundles.rows,bundle_orders:orders.rows,products:products.rows});
 }
 const b=req.body||{};
 if(b.action==='add_credit_package'){
  const type=['sms','video'].includes(b.credit_type)?b.credit_type:'',credits=Number(b.credits),price=Number(b.amount_kes);
  if(!type||!Number.isSafeInteger(credits)||credits<1||credits>1000000||!Number.isSafeInteger(price)||price<1)return res.status(400).json({error:'Enter a valid credit type, credits and whole KSh price.'});
  const r=await db.query("INSERT INTO service_credit_packages(credit_type,credits,amount_kes) VALUES($1,$2,$3) RETURNING *",[type,credits,price]);return res.status(201).json({package:r.rows[0]});
 }
 if(b.action==='add_bundle'){
  const category=['airtime','data'].includes(b.category)?b.category:'',name=clean(b.name,100),price=Number(b.amount_kes);
  if(!category||name.length<2||!Number.isSafeInteger(price)||price<1)return res.status(400).json({error:'Enter bundle category, name and whole KSh selling price.'});
  let value=null,qty=null,unit=null,validity=null;
  if(category==='airtime'){value=Number(b.airtime_value_kes||price);if(!Number.isFinite(value)||value<1)return res.status(400).json({error:'Enter a valid airtime value.'});}
  else{qty=Number(b.data_quantity);unit=['MB','GB'].includes(b.data_unit)?b.data_unit:'';validity=['Day','Week','BiWeek','Month','Quarterly'].includes(b.validity)?b.validity:'';if(!Number.isFinite(qty)||qty<=0||!unit||!validity)return res.status(400).json({error:'Data bundles require quantity, MB/GB unit and validity.'});}
  const r=await db.query("INSERT INTO telco_bundle_catalog(category,name,amount_kes,airtime_value_kes,data_quantity,data_unit,validity) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *",[category,name,price,value,qty,unit,validity]);return res.status(201).json({bundle:r.rows[0]});
 }
 if(b.action==='set_active'){
  const table=b.kind==='bundle'?'telco_bundle_catalog':b.kind==='credit'?'service_credit_packages':'',id=Number(b.id);
  if(!table||!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Invalid catalogue item.'});
  const r=await db.query('UPDATE '+table+' SET active=$1 WHERE id=$2 RETURNING id,active',[!!b.active,id]);return r.rows.length?res.json({item:r.rows[0]}):res.status(404).json({error:'Catalogue item not found.'});
 }
 if(b.action==='bundle_status'){
  const id=Number(b.id),status=['fulfilled','failed'].includes(b.status)?b.status:'';
  if(!Number.isSafeInteger(id)||!status)return res.status(400).json({error:'Invalid order update.'});
  const r=await db.query("UPDATE telco_bundle_orders SET status=$1,provider_note=$2,updated_at=now() WHERE id=$3 AND status IN ('paid_pending_fulfillment','submitted') RETURNING id,status",[status,clean(b.note,240),id]);
  return r.rows.length?res.json({order:r.rows[0]}):res.status(404).json({error:'Pending bundle order not found.'});
 }
 return res.status(400).json({error:'Unknown commerce administration action.'});
}