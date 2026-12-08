-- Finalize secure webhook settlement routines.
ALTER TABLE service_credit_packages NO FORCE ROW LEVEL SECURITY;
ALTER TABLE telco_bundle_catalog NO FORCE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION settle_elevate_mpesa_payment(
 p_receipt TEXT,p_description TEXT,p_payload JSONB,p_checkout TEXT,p_amount INTEGER,p_phone TEXT
)
RETURNS TABLE(payment_id BIGINT,purpose TEXT,reference_id BIGINT,user_id TEXT,amount_kes INTEGER)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = app_6e57de3532c66972
SET row_security = off
AS $$
DECLARE
 v_payment mpesa_payments%ROWTYPE;
 v_package service_credit_packages%ROWTYPE;
 v_order marketplace_orders%ROWTYPE;
 v_stock INTEGER;
BEGIN
 UPDATE mpesa_payments AS m
 SET status='paid',mpesa_receipt=p_receipt,result_description=p_description,callback_payload=p_payload,paid_at=now()
 WHERE m.checkout_request_id=p_checkout AND m.status='pending' AND m.amount_kes=p_amount
   AND RIGHT(m.phone_number,9)=RIGHT(p_phone,9)
 RETURNING m.* INTO v_payment;
 IF NOT FOUND THEN RETURN; END IF;

 IF v_payment.purpose='service_credit' THEN
   SELECT * INTO v_package FROM service_credit_packages WHERE id=v_payment.reference_id AND active=true;
   IF NOT FOUND THEN RAISE EXCEPTION 'Paid Elevate credit package is no longer active'; END IF;
   INSERT INTO service_wallets(user_id,sms_credits,video_credits)
   VALUES(v_payment.user_id,
     CASE WHEN v_package.credit_type='sms' THEN v_package.credits ELSE 0 END,
     CASE WHEN v_package.credit_type='video' THEN v_package.credits ELSE 0 END)
   ON CONFLICT ON CONSTRAINT service_wallets_pkey DO UPDATE SET
     sms_credits=service_wallets.sms_credits+EXCLUDED.sms_credits,
     video_credits=service_wallets.video_credits+EXCLUDED.video_credits,updated_at=now();
   INSERT INTO service_transactions(user_id,service,credit_type,amount,kind,reference)
   VALUES(v_payment.user_id,'purchase',v_package.credit_type,v_package.credits,'purchase','M-Pesa '||p_receipt);
 ELSIF v_payment.purpose='marketplace_order' THEN
   SELECT * INTO v_order FROM marketplace_orders WHERE id=v_payment.reference_id FOR UPDATE;
   IF FOUND THEN
     SELECT mp.stock INTO v_stock FROM marketplace_products AS mp WHERE mp.id=v_order.product_id FOR UPDATE;
     IF v_stock IS NOT NULL AND v_stock>=v_order.quantity THEN
       UPDATE marketplace_products AS mp SET stock=mp.stock-v_order.quantity,updated_at=now() WHERE mp.id=v_order.product_id;
       UPDATE marketplace_orders AS mo SET status='paid',updated_at=now() WHERE mo.id=v_order.id;
     ELSE
       UPDATE marketplace_orders AS mo SET status='paid_stock_issue',updated_at=now() WHERE mo.id=v_order.id;
     END IF;
   END IF;
 ELSIF v_payment.purpose='telco_bundle' THEN
   UPDATE telco_bundle_orders AS bo SET status='paid_pending_fulfillment',updated_at=now() WHERE bo.id=v_payment.reference_id;
 END IF;
 RETURN QUERY SELECT v_payment.id,v_payment.purpose,v_payment.reference_id,v_payment.user_id,v_payment.amount_kes;
END;
$$;

CREATE OR REPLACE FUNCTION fail_elevate_mpesa_payment(p_checkout TEXT,p_description TEXT,p_payload JSONB)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = app_6e57de3532c66972
SET row_security = off
AS $$
DECLARE v_count INTEGER;
BEGIN
 UPDATE mpesa_payments AS m SET status='failed',result_description=p_description,callback_payload=p_payload
 WHERE m.checkout_request_id=p_checkout AND m.status='pending';
 GET DIAGNOSTICS v_count = ROW_COUNT;
 RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION get_elevate_bundle_order_for_provider(p_order_id BIGINT)
RETURNS TABLE(order_id BIGINT,recipient_phone TEXT,category TEXT,amount_kes INTEGER,airtime_value_kes INTEGER,data_quantity NUMERIC,data_unit TEXT,validity TEXT)
LANGUAGE sql SECURITY DEFINER
SET search_path = app_6e57de3532c66972
SET row_security = off
AS $$
 SELECT o.id,o.recipient_phone,c.category,o.amount_kes,c.airtime_value_kes,c.data_quantity,c.data_unit,c.validity
 FROM telco_bundle_orders AS o JOIN telco_bundle_catalog AS c ON c.id=o.catalog_id
 WHERE o.id=p_order_id AND o.status='paid_pending_fulfillment'
$$;

CREATE OR REPLACE FUNCTION update_elevate_bundle_provider_result(p_order_id BIGINT,p_status TEXT,p_reference TEXT,p_note TEXT)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = app_6e57de3532c66972
SET row_security = off
AS $$
DECLARE v_count INTEGER;
BEGIN
 UPDATE telco_bundle_orders AS o SET
   status=CASE WHEN p_status='submitted' THEN 'submitted' ELSE 'paid_pending_fulfillment' END,
   provider_reference=LEFT(COALESCE(p_reference,''),120),
   provider_note=LEFT(COALESCE(p_note,''),240),
   updated_at=now()
 WHERE o.id=p_order_id AND o.status='paid_pending_fulfillment';
 GET DIAGNOSTICS v_count = ROW_COUNT;
 RETURN v_count;
END;
$$;