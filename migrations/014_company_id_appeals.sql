CREATE TABLE IF NOT EXISTS company_id_appeals (
 id BIGSERIAL PRIMARY KEY,
 application_id BIGINT NOT NULL REFERENCES company_id_applications(id) ON DELETE CASCADE,
 member_user_id TEXT NOT NULL,
 issue_description TEXT NOT NULL,
 requested_changes JSONB NOT NULL DEFAULT '{}'::jsonb,
 attachment_key TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'pending',
 admin_note TEXT NOT NULL DEFAULT '',
 correction_method TEXT NOT NULL DEFAULT '',
 submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 reviewed_by TEXT NOT NULL DEFAULT '',
 reviewed_at TIMESTAMPTZ,
 corrected_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS company_id_appeals_member_idx ON company_id_appeals(member_user_id,submitted_at DESC);
CREATE INDEX IF NOT EXISTS company_id_appeals_status_idx ON company_id_appeals(status,submitted_at DESC);