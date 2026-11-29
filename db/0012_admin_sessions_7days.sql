-- ARK_ADMIN_SESSION_7D_V1 - run once on remote D1 BEFORE deploying the new frontend.
CREATE TABLE IF NOT EXISTS ark_admin_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL,
  sub TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ark_admin_sessions_expiry ON ark_admin_sessions(expires_at);
-- Session secrets are hashed before saving. Never store raw Google tokens.
