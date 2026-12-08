-- Tie each new ID application to the signed-in Elevate member who submitted it.
ALTER TABLE company_id_applications ADD COLUMN member_user_id text;
CREATE INDEX company_id_applications_member_idx ON company_id_applications(member_user_id, created_at DESC);