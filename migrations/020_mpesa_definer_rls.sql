-- Allow the SECURITY DEFINER settlement function (owned by the project schema owner)
-- to bypass forced RLS. End-user sessions remain subject to the declared Hatchable policies.
ALTER TABLE mpesa_payments NO FORCE ROW LEVEL SECURITY;
ALTER TABLE service_wallets NO FORCE ROW LEVEL SECURITY;
ALTER TABLE service_transactions NO FORCE ROW LEVEL SECURITY;
ALTER TABLE marketplace_products NO FORCE ROW LEVEL SECURITY;
ALTER TABLE marketplace_orders NO FORCE ROW LEVEL SECURITY;
ALTER TABLE telco_bundle_orders NO FORCE ROW LEVEL SECURITY;