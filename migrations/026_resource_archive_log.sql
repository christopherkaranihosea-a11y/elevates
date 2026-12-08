CREATE TABLE IF NOT EXISTS resource_archive_log (
 id BIGSERIAL PRIMARY KEY,
 storage_key TEXT NOT NULL,
 action TEXT NOT NULL,
 bytes BIGINT NOT NULL DEFAULT 0,
 actor TEXT NOT NULL DEFAULT '',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS resource_archive_log_created_idx ON resource_archive_log(created_at DESC);