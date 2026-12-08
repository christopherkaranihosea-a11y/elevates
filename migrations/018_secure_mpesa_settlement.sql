-- Run M-Pesa settlement with a narrowly scoped definer function.
-- The public Safaricom webhook must not receive direct write access to members' wallets.
CREATE OR REPLACE FUNCTION settle_elevate_mpesa_payment(
 p_receipt TEXT,
 p_description TEXT,
 p_payload JSONB,
 p_checkout TEXT,
 p_amount INTEGER,
 p_phone TEXT
)
RETURNS TABLE(payment_id BIGINT,purpose TEXT,reference_id BIGINT,user_id TEXT,amount_kes INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app_6e57de3532c66972
SET row_security = off
AS $$
DECLARE
 v_payment mpesa_payments%ROWTYPE;
 v_package service_credit_packages%ROWTYPE;
 v_order marketplace_orders%ROWTYPE;
 v_stock INTEGER;
BEGIN
 UPDATE mpesa_payments
 SET status='paid',mpesa_receipt=p_receipt,result_description=p_description,
     callback_payload=p_payload,paid_at=now()
 WHERE checkout_request_id=p_checkout
   AND status='pending'
   AND amount_kes=p_amount
   AND RIGHT(phone_number,9)=RIGHT(p_phone,9)
 RETURNING * INTO v_payment;

 IF NOT FOUND THEN
   RETURN;
 END IF;

 IF v_payment.purpose='service_credit' THEN
   SELECT * INTO v_package FROM service_credit_packages
   WHERE id=v_payment.reference_id AND active=true;
   IF NOT FOUND THEN
     RAISE EXCEPTION 'Paid Elevate credit package is no longer active';
   END IF;

   INSERT INTO service_wallets(user_id,sms_credits,video_credits)
   VALUES(
     v_payment.user_id,
     CASE WHEN v_package.credit_type='sms' THEN v_package.credits ELSE 0 END,
     CASE WHEN v_package.credit_type='video' THEN v_package.credits ELSE 0 END
   )
   ON CONFLICT(user_id) DO UPDATE SET
     sms_credits=service_wallets.sms_credits+EXCLUDED.sms_credits,
     video_credits=service_wallets.video_credits+EXCLUDED.video_credits,
     updated_at=now();

   INSERT INTO service_transactions(user_id,service,credit_type,amount,kind,reference)
   VALUES(v_payment.user_id,'purchase',v_package.credit_type,v_package.credits,'purchase','M-Pesa '||p_receipt);

 ELSIF v_payment.purpose='marketplace_order' THEN
   SELECT * INTO v_order FROM marketplace_orders
   WHERE id=v_payment.reference_id FOR UPDATE;
   IF FOUND THEN
     SELECT stock INTO v_stock FROM marketplace_products
     WHERE id=v_order.product_id FOR UPDATE;
     IF v_stock IS NOT NULL AND v_stock>=v_order.quantity THEN
       UPDATE marketplace_products SET stock=stock-v_order.quantity,updated_at=now()
       WHERE id=v_order.product_id;
       UPDATE marketplace_orders SET status='paid',updated_at=now() WHERE id=v_order.id;
     ELSE
       UPDATE marketplace_orders SET status='paid_stock_issue',updated_at=now() WHERE id=v_order.id;
     END IF;
   END IF;

 ELSIF v_payment.purpose='telco_bundle' THEN
   UPDATE telco_bundle_orders
   SET status='paid_pending_fulfillment',updated_at=now()
   WHERE id=v_payment.reference_id;
 END IF;

 RETURN QUERY SELECT v_payment.id,v_payment.purpose,v_payment.reference_id,v_payment.user_id,v_payment.amount_kes;
END;
$$;