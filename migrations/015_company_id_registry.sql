-- Central registry prevents duplicate Elevate IDs across every issuing workflow.
CREATE TABLE IF NOT EXISTS company_id_registry (
 company_id TEXT PRIMARY KEY,
 source TEXT NOT NULL,
 source_record_id BIGINT,
 status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','active','retired','void')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO company_id_registry(company_id,source,source_record_id,status)
 SELECT company_id,'application',id,CASE WHEN status='approved' THEN 'active' ELSE 'reserved' END
 FROM company_id_applications WHERE company_id IS NOT NULL
 ON CONFLICT(company_id) DO NOTHING;
INSERT INTO company_id_registry(company_id,source,source_record_id,status)
 SELECT company_id,'portal',id,'active'
 FROM company_portal_members
 ON CONFLICT(company_id) DO NOTHING;
INSERT INTO company_id_registry(company_id,source,source_record_id,status)
 SELECT company_id,'legacy_record',id,CASE WHEN verification_status='approved' THEN 'active' ELSE 'reserved' END
 FROM company_member_records WHERE company_id IS NOT NULL
 ON CONFLICT(company_id) DO NOTHING;
CREATE UNIQUE INDEX IF NOT EXISTS company_id_applications_one_pending_per_member
 ON company_id_applications(member_user_id)
 WHERE member_user_id IS NOT NULL AND status='pending';
CREATE UNIQUE INDEX IF NOT EXISTS company_id_appeals_one_pending_per_application
 ON company_id_appeals(application_id)
 WHERE status='pending';
ALTER TABLE company_id_appeals
 ADD CONSTRAINT company_id_appeals_status_check
 CHECK (status IN ('pending','corrected','rejected'));