import {db} from 'hatchable';
export const access='user';
export const methods=['GET','POST'];
const clean=(v,n)=>String(v??'').trim().slice(0,n);
const phone=v=>{let s=String(v||'').replace(/[\s()-]/g,'');if(s.startsWith('+'))s=s.slice(1);if(s.startsWith('0'))s='254'+s.slice(1);if(s.startsWith('7')||s.startsWith('1'))s='254'+s;return /^254[17]\d{8}$/.test(s)?s:''};
export default async function(req,res){
 const me=req.user.id;
 if(req.method==='GET'){
  const [products,bundles,packages,orders,sms]=await Promise.all([
   db.query("SELECT p.id,p.seller_user_id,p.title,p.description,p.category,p.price_kes,p.stock,p.image_url,p.created_at,COALESCE(m.display_name,'Elevate seller') AS seller_name FROM marketplace_products p LEFT JOIN member_profiles m ON m.user_id=p.seller_user_id WHERE p.status='active' AND p.stock>0 ORDER BY p.created_at DESC LIMIT 100"),
   db.query("SELECT id,category,name,amount_kes,airtime_value_kes,data_quantity,data_unit,validity FROM telco_bundle_catalog WHERE active=true ORDER BY category,amount_kes"),
   db.query("SELECT id,credit_type,credits,amount_kes FROM service_credit_packages WHERE active=true ORDER BY credit_type,amount_kes"),
   db.query("SELECT o.id,o.product_id,o.quantity,o.amount_kes,o.status,o.created_at,p.title,p.seller_user_id FROM marketplace_orders o JOIN marketplace_products p ON p.id=o.product_id WHERE o.buyer_user_id=$1 OR o.seller_user_id=$1 ORDER BY o.created_at DESC LIMIT 50",[me]),
   db.query("SELECT id,recipient_phone,message_text,segments,status,created_at FROM external_sms_messages WHERE user_id=$1 ORDER BY id DESC LIMIT 30",[me])
  ]);
  const b=await db.query("SELECT id,catalog_id,recipient_phone,amount_kes,status,provider_reference,created_at FROM telco_bundle_orders WHERE user_id=$1 ORDER BY id DESC LIMIT 30",[me]);
  return res.json({products:products.rows,bundles:bundles.rows,credit_packages:packages.rows,orders:orders.rows,bundle_orders:b.rows,sms_messages:sms.rows});
 }
 const b=req.body||{};
 if(b.action==='create_listing'){
  const title=clean(b.title,120),description=clean(b.description,3000),category=clean(b.category,60)||'General',price=Number(b.price_kes),stock=Number(b.stock??1),image=clean(b.image_url,500);
  if(title.length<2||!Number.isSafeInteger(price)||price<1||price>10000000||!Number.isSafeInteger(stock)||stock<0||stock>100000)return res.status(400).json({error:'Enter a valid product name, whole-number KSh price and stock quantity.'});
  if(image&&!/^https:\/\//i.test(image))return res.status(400).json({error:'Product image must use a secure HTTPS link.'});
  const r=await db.query("INSERT INTO marketplace_products(seller_user_id,title,description,category,price_kes,stock,image_url) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,title,price_kes,stock,status",[me,title,description,category,price,stock,image]);
  return res.status(201).json({product:r.rows[0],message:'Your marketplace listing is live.'});
 }
 if(b.action==='create_marketplace_order'){
  const id=Number(b.product_id),quantity=Number(b.quantity||1);
  if(!Number.isSafeInteger(id)||id<1||!Number.isSafeInteger(quantity)||quantity<1||quantity>100)return res.status(400).json({error:'Choose a valid product quantity.'});
  const product=await db.query("SELECT id,seller_user_id,price_kes,stock FROM marketplace_products WHERE id=$1 AND status='active'",[id]);
  if(!product.rows.length)return res.status(404).json({error:'This product is no longer available.'});
  const p=product.rows[0];if(p.seller_user_id===me)return res.status(400).json({error:'You cannot buy your own listing.'});if(Number(p.stock)<quantity)return res.status(409).json({error:'There is not enough stock for this order.'});
  const existing=await db.query("SELECT id,amount_kes,status FROM marketplace_orders WHERE product_id=$1 AND buyer_user_id=$2 AND status='pending_payment' ORDER BY id DESC LIMIT 1",[id,me]);
  if(existing.rows.length)return res.status(200).json({order:existing.rows[0],message:'Existing unpaid order found. Continue to M-Pesa checkout.'});
  const order=await db.query("INSERT INTO marketplace_orders(product_id,buyer_user_id,seller_user_id,quantity,amount_kes) VALUES($1,$2,$3,$4,$5) RETURNING id,amount_kes,status",[id,me,p.seller_user_id,quantity,Number(p.price_kes)*quantity]);
  return res.status(201).json({order:order.rows[0],message:'Marketplace order created. Continue to M-Pesa checkout.'});
 }
 if(b.action==='create_bundle_order'){
  const id=Number(b.catalog_id),to=phone(b.recipient_phone);
  if(!Number.isSafeInteger(id)||id<1||!to)return res.status(400).json({error:'Choose a bundle and enter a valid Kenyan mobile number.'});
  const c=await db.query("SELECT id,amount_kes FROM telco_bundle_catalog WHERE id=$1 AND active=true",[id]);
  if(!c.rows.length)return res.status(404).json({error:'This bundle is no longer available.'});
  const r=await db.query("INSERT INTO telco_bundle_orders(user_id,catalog_id,recipient_phone,amount_kes) VALUES($1,$2,$3,$4) RETURNING id,amount_kes,status",[me,id,to,c.rows[0].amount_kes]);
  return res.status(201).json({order:r.rows[0],message:'Bundle order created. Continue to M-Pesa checkout.'});
 }
 return res.status(400).json({error:'Unknown commerce action.'});
}