CREATE TABLE IF NOT EXISTS account_security (
  user_id TEXT PRIMARY KEY,
  pin_salt TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  pin_set_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  pin_verified_at TIMESTAMPTZ
);