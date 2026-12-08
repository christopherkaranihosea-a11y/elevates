ALTER TABLE posts ADD COLUMN IF NOT EXISTS video_key TEXT;
ALTER TABLE posts DROP CONSTRAINT IF EXISTS posts_body_check;
ALTER TABLE posts ADD CONSTRAINT posts_content_check CHECK (char_length(body) BETWEEN 0 AND 5000 AND (char_length(body) > 0 OR image_key IS NOT NULL OR video_key IS NOT NULL));