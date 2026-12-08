-- Commerce, M-Pesa checkout, external SMS and mobile bundle support. Additive only.
CREATE TABLE IF NOT EXISTS marketplace_products (
 id BIGSERIAL PRIMARY KEY,
 seller_user_id TEXT NOT NULL,
 title TEXT NOT NULL CHECK(char_length(title) BETWEEN 2 AND 120),
 description TEXT NOT NULL DEFAULT '' CHECK(char_length(description)<=3000),
 category TEXT NOT NULL DEFAULT 'General',
 price_kes INTEGER NOT NULL CHECK(price_kes>0),
 stock INTEGER NOT NULL DEFAULT 1 CHECK(stock>=0),
 image_url TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused','removed')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS marketplace_products_active_idx ON marketplace_products(status,created_at DESC);
CREATE INDEX IF NOT EXISTS marketplace_products_seller_idx ON marketplace_products(seller_user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS marketplace_orders (
 id BIGSERIAL PRIMARY KEY,
 product_id BIGINT NOT NULL REFERENCES marketplace_products(id),
 buyer_user_id TEXT NOT NULL,
 seller_user_id TEXT NOT NULL,
 quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity>0),
 amount_kes INTEGER NOT NULL CHECK(amount_kes>0),
 status TEXT NOT NULL DEFAULT 'pending_payment' CHECK(status IN ('pending_payment','paid','paid_stock_issue','fulfilled','cancelled')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS marketplace_orders_buyer_idx ON marketplace_orders(buyer_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS marketplace_orders_seller_idx ON marketplace_orders(seller_user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS service_credit_packages (
 id BIGSERIAL PRIMARY KEY,
 credit_type TEXT NOT NULL CHECK(credit_type IN ('sms','video')),
 credits INTEGER NOT NULL CHECK(credits>0),
 amount_kes INTEGER NOT NULL CHECK(amount_kes>0),
 active BOOLEAN NOT NULL DEFAULT true,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS telco_bundle_catalog (
 id BIGSERIAL PRIMARY KEY,
 category TEXT NOT NULL CHECK(category IN ('airtime','data')),
 name TEXT NOT NULL,
 amount_kes INTEGER NOT NULL CHECK(amount_kes>0),
 airtime_value_kes INTEGER,
 data_quantity NUMERIC(12,2),
 data_unit TEXT CHECK(data_unit IN ('MB','GB')),
 validity TEXT CHECK(validity IN ('Day','Week','BiWeek','Month','Quarterly')),
 active BOOLEAN NOT NULL DEFAULT true,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS telco_bundle_orders (
 id BIGSERIAL PRIMARY KEY,
 user_id TEXT NOT NULL,
 catalog_id BIGINT NOT NULL REFERENCES telco_bundle_catalog(id),
 recipient_phone TEXT NOT NULL,
 amount_kes INTEGER NOT NULL CHECK(amount_kes>0),
 status TEXT NOT NULL DEFAULT 'pending_payment' CHECK(status IN ('pending_payment','paid_pending_fulfillment','submitted','fulfilled','failed')),
 provider_reference TEXT NOT NULL DEFAULT '',
 provider_note TEXT NOT NULL DEFAULT '',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS telco_bundle_orders_user_idx ON telco_bundle_orders(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS mpesa_payments (
 id BIGSERIAL PRIMARY KEY,
 user_id TEXT NOT NULL,
 purpose TEXT NOT NULL CHECK(purpose IN ('marketplace_order','service_credit','telco_bundle')),
 reference_id BIGINT NOT NULL,
 amount_kes INTEGER NOT NULL CHECK(amount_kes>0),
 phone_number TEXT NOT NULL,
 merchant_request_id TEXT NOT NULL DEFAULT '',
 checkout_request_id TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','failed')),
 mpesa_receipt TEXT NOT NULL DEFAULT '',
 result_description TEXT NOT NULL DEFAULT '',
 callback_payload JSONB,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 paid_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS mpesa_checkout_request_unique ON mpesa_payments(checkout_request_id) WHERE checkout_request_id<>'';
CREATE INDEX IF NOT EXISTS mpesa_payments_user_idx ON mpesa_payments(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS external_sms_messages (
 id BIGSERIAL PRIMARY KEY,
 user_id TEXT NOT NULL,
 client_request_id TEXT NOT NULL,
 recipient_phone TEXT NOT NULL,
 message_text TEXT NOT NULL,
 segments INTEGER NOT NULL CHECK(segments>0),
 credits_charged INTEGER NOT NULL CHECK(credits_charged>0),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','failed')),
 provider_message_id TEXT NOT NULL DEFAULT '',
 provider_note TEXT NOT NULL DEFAULT '',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(user_id,client_request_id)
);
CREATE INDEX IF NOT EXISTS external_sms_user_idx ON external_sms_messages(user_id,created_at DESC);