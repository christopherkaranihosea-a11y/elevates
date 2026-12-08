CREATE TABLE IF NOT EXISTS student_files (
 id BIGSERIAL PRIMARY KEY,
 user_id TEXT NOT NULL,
 file_type TEXT NOT NULL DEFAULT 'document',
 title TEXT NOT NULL,
 description TEXT NOT NULL DEFAULT '',
 original_name TEXT NOT NULL DEFAULT '',
 file_key TEXT,
 content_json JSONB,
 source_attempt_id BIGINT REFERENCES exam_attempts(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_files_user_created_idx ON student_files(user_id,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS student_files_attempt_type_unique ON student_files(user_id,source_attempt_id,file_type) WHERE source_attempt_id IS NOT NULL;
ALTER TABLE exam_question_bank ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'curated';
ALTER TABLE exam_attempts ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS exam_attempt_answers_attempt_idx ON exam_attempt_answers(attempt_id,id);
CREATE TABLE IF NOT EXISTS ai_usage (
 id BIGSERIAL PRIMARY KEY,
 user_id TEXT NOT NULL,
 action TEXT NOT NULL CHECK(action IN ('chat','image')),
 model TEXT NOT NULL DEFAULT '',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_usage_user_day_idx ON ai_usage(user_id,action,created_at DESC);
CREATE TABLE IF NOT EXISTS search_cache (
 cache_key TEXT PRIMARY KEY,
 results_json JSONB NOT NULL,
 expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS search_usage (
 id BIGSERIAL PRIMARY KEY,
 ip_hash TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS search_usage_ip_day_idx ON search_usage(ip_hash,created_at DESC);