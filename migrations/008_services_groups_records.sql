ALTER TABLE chat_groups ADD COLUMN IF NOT EXISTS photo_key TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS service_wallets (
 user_id TEXT PRIMARY KEY,
 sms_credits BIGINT NOT NULL DEFAULT 0 CHECK(sms_credits>=0),
 video_credits BIGINT NOT NULL DEFAULT 0 CHECK(video_credits>=0),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS service_prices (
 service TEXT PRIMARY KEY CHECK(service IN ('chat_message','video_view')),
 credits BIGINT NOT NULL CHECK(credits>0),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO service_prices(service,credits) VALUES('chat_message',1),('video_view',5) ON CONFLICT(service) DO NOTHING;
CREATE TABLE IF NOT EXISTS service_transactions (
 id BIGSERIAL PRIMARY KEY,user_id TEXT NOT NULL,service TEXT NOT NULL,credit_type TEXT NOT NULL CHECK(credit_type IN ('sms','video')),
 amount BIGINT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('purchase','usage','adjustment')),reference TEXT NOT NULL DEFAULT '',created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS service_transactions_user_idx ON service_transactions(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS service_payment_requests (
 id BIGSERIAL PRIMARY KEY,user_id TEXT NOT NULL,credit_type TEXT NOT NULL CHECK(credit_type IN ('sms','video')),credits BIGINT NOT NULL CHECK(credits>0),
 payment_method TEXT NOT NULL CHECK(payment_method IN ('manual','mpesa','card')),payment_reference TEXT NOT NULL DEFAULT '',amount_kes NUMERIC(12,2) NOT NULL CHECK(amount_kes>0),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),reviewed_at TIMESTAMPTZ,reviewed_by TEXT
);
CREATE TABLE IF NOT EXISTS company_admins(user_id TEXT PRIMARY KEY,granted_by TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS company_member_records(
 id BIGSERIAL PRIMARY KEY,account_code TEXT NOT NULL UNIQUE,full_name TEXT NOT NULL,registration_cipher TEXT NOT NULL DEFAULT '',phone_cipher TEXT NOT NULL DEFAULT '',id_cipher TEXT NOT NULL DEFAULT '',notes TEXT NOT NULL DEFAULT '',created_by TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS company_records_name_idx ON company_member_records(full_name);