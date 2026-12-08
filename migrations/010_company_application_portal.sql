CREATE SEQUENCE IF NOT EXISTS elevate_company_id_seq START WITH 1 INCREMENT BY 1;
CREATE TABLE IF NOT EXISTS company_id_applications (
 id BIGSERIAL PRIMARY KEY,
 application_ref TEXT NOT NULL UNIQUE,
 full_name TEXT NOT NULL,
 date_of_birth DATE,
 gender TEXT NOT NULL,
 country TEXT NOT NULL,
 county TEXT NOT NULL,
 location TEXT NOT NULL,
 phone_cipher TEXT NOT NULL,
 photo_key TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
 company_id TEXT UNIQUE,
 reviewed_by TEXT NOT NULL DEFAULT '',
 reviewed_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS company_id_applications_status_idx ON company_id_applications(status,created_at DESC);
CREATE TABLE IF NOT EXISTS company_portal_members (
 id BIGSERIAL PRIMARY KEY,
 application_id BIGINT NOT NULL UNIQUE REFERENCES company_id_applications(id),
 company_id TEXT NOT NULL UNIQUE,
 full_name TEXT NOT NULL,
 phone_cipher TEXT NOT NULL,
 phone_lookup TEXT NOT NULL UNIQUE,
 national_id_cipher TEXT NOT NULL,
 pin_salt TEXT NOT NULL,
 pin_hash TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 last_login_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS company_portal_members_company_id_idx ON company_portal_members(company_id);