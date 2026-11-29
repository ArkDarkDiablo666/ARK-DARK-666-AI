-- ARK_ACCOUNT_LOCK_USERS_AND_ACTIVITY_V1_20261115
-- Run once (safe CREATE IF NOT EXISTS). Existing users, usage and events are untouched.
CREATE TABLE IF NOT EXISTS ark_account_locks (
  email TEXT NOT NULL PRIMARY KEY COLLATE NOCASE,
  locked INTEGER NOT NULL DEFAULT 1 CHECK (locked IN (0,1)),
  reason TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL,
  updated_by TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ark_account_locks_status ON ark_account_locks (locked, updated_at);
CREATE TABLE IF NOT EXISTS ark_account_lock_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL COLLATE NOCASE,
  action TEXT NOT NULL CHECK (action IN ('lock','unlock')),
  reason TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ark_account_lock_history_email_ts
ON ark_account_lock_history (email,ts DESC);
