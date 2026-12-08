ALTER TABLE posts ADD COLUMN IF NOT EXISTS image_key TEXT;
ALTER TABLE posts ALTER COLUMN body SET DEFAULT '';
ALTER TABLE member_profiles ADD COLUMN IF NOT EXISTS member_type TEXT NOT NULL DEFAULT 'general' CHECK (member_type IN ('general','student'));
ALTER TABLE member_profiles ADD COLUMN IF NOT EXISTS university TEXT NOT NULL DEFAULT '';
ALTER TABLE member_profiles ADD COLUMN IF NOT EXISTS course TEXT NOT NULL DEFAULT '';
ALTER TABLE member_profiles ADD COLUMN IF NOT EXISTS study_year TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS student_opportunities (
 id BIGSERIAL PRIMARY KEY,
 created_by TEXT NOT NULL,
 title TEXT NOT NULL,
 opportunity_type TEXT NOT NULL CHECK (opportunity_type IN ('Scholarship','Bursary','Internship','Attachment','Job','Training','Campus event','Other')),
 description TEXT NOT NULL DEFAULT '',
 eligibility TEXT NOT NULL DEFAULT '',
 deadline DATE,
 application_link TEXT NOT NULL DEFAULT '',
 is_active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_opportunities_active_idx ON student_opportunities(is_active, created_at DESC);