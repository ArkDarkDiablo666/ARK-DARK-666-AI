CREATE TABLE IF NOT EXISTS figma_bridge_sessions (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE,
  token_hash TEXT NOT NULL UNIQUE,
  user_email TEXT,
  file_key TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS figma_edit_jobs (
  id TEXT PRIMARY KEY,
  user_email TEXT NOT NULL,
  file_key TEXT NOT NULL,
  payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  session_id TEXT,
  result TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS figma_jobs_lookup
ON figma_edit_jobs(
  user_email, file_key, status, created_at
);

CREATE INDEX IF NOT EXISTS figma_sessions_user
ON figma_bridge_sessions(
  user_email, expires_at
);
