ALTER TABLE company_member_records
 ADD COLUMN IF NOT EXISTS company_id TEXT,
 ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'pending',
 ADD COLUMN IF NOT EXISTS verified_by TEXT NOT NULL DEFAULT '',
 ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
 ADD COLUMN IF NOT EXISTS photo_key TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS company_member_records_company_id_uq
 ON company_member_records(company_id) WHERE company_id IS NOT NULL;
CREATE SEQUENCE IF NOT EXISTS elevate_company_id_seq START WITH 1 INCREMENT BY 1;