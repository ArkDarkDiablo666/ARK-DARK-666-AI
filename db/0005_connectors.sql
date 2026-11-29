-- Migration cho Cloudflare D1.
-- Token được mã hóa bằng CONNECT_ENCRYPTION_KEY.

CREATE TABLE IF NOT EXISTS connected_accounts (
  user_email TEXT NOT NULL,
  provider TEXT NOT NULL,
  token_cipher TEXT NOT NULL,
  scopes TEXT NOT NULL DEFAULT '',
  expires_at INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_email, provider)
);

CREATE TABLE IF NOT EXISTS connector_oauth_states (
  state TEXT PRIMARY KEY,
  user_email TEXT NOT NULL,
  provider TEXT NOT NULL,
  verifier TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS connector_pending_actions (
  id TEXT PRIMARY KEY,
  user_email TEXT NOT NULL,
  provider TEXT NOT NULL,
  action TEXT NOT NULL,
  arguments TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  completed_at INTEGER,
  result TEXT
);

CREATE INDEX IF NOT EXISTS connector_pending_by_user
ON connector_pending_actions(
  user_email,
  status,
  created_at DESC
);