CREATE TABLE IF NOT EXISTS notifications (
 id BIGSERIAL PRIMARY KEY,
 user_id TEXT NOT NULL,
 actor_user_id TEXT,
 notification_type TEXT NOT NULL,
 title TEXT NOT NULL,
 body TEXT NOT NULL DEFAULT '',
 link TEXT NOT NULL DEFAULT 'home',
 entity_key TEXT NOT NULL DEFAULT '',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 read_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS notifications_user_unread_idx ON notifications(user_id, read_at, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS student_resources (
 id BIGSERIAL PRIMARY KEY,
 user_id TEXT NOT NULL,
 uploader_name TEXT NOT NULL DEFAULT 'Student',
 course_name TEXT NOT NULL,
 course_code TEXT NOT NULL DEFAULT '',
 unit_code TEXT NOT NULL DEFAULT '',
 unit_title TEXT NOT NULL,
 resource_type TEXT NOT NULL CHECK(resource_type IN ('image','pdf')),
 title TEXT NOT NULL,
 description TEXT NOT NULL DEFAULT '',
 file_key TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 reviewed_at TIMESTAMPTZ,
 reviewed_by TEXT,
 rejection_reason TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS student_resources_approved_idx ON student_resources(status, course_code, unit_code, created_at DESC);
CREATE INDEX IF NOT EXISTS student_resources_search_idx ON student_resources(unit_code, unit_title, title);

CREATE OR REPLACE FUNCTION elevate_add_notifications(
 p_targets TEXT[], p_actor TEXT, p_type TEXT, p_title TEXT, p_body TEXT, p_link TEXT, p_entity TEXT
) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inserted_count INTEGER;
BEGIN
 IF p_actor IS DISTINCT FROM current_setting('hatchable.user_id', true) THEN
  RAISE EXCEPTION 'Notification actor does not match the signed-in member';
 END IF;
 INSERT INTO notifications(user_id,actor_user_id,notification_type,title,body,link,entity_key)
 SELECT DISTINCT target,p_actor,p_type,p_title,p_body,p_link,p_entity
 FROM unnest(COALESCE(p_targets,ARRAY[]::TEXT[])) AS target
 WHERE target IS NOT NULL AND target<>p_actor;
 GET DIAGNOSTICS inserted_count = ROW_COUNT;
 RETURN inserted_count;
END $$;
