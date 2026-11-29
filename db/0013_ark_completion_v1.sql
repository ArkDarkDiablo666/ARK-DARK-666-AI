-- ARK_COMPLETION_V1 migration. Run only on the confirmed D1 DB binding.
-- Idempotent CREATE-only: no deletion or mutation of existing tables.
CREATE TABLE IF NOT EXISTS ark_completion_jobs (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  mode TEXT NOT NULL,
  prompt TEXT NOT NULL,
  requirements_json TEXT NOT NULL DEFAULT '[]',
  context_text TEXT NOT NULL DEFAULT '',
  stack TEXT NOT NULL DEFAULT '',
  max_attempts INTEGER NOT NULL DEFAULT 5,
  max_runtime_ms INTEGER NOT NULL DEFAULT 900000,
  attempts INTEGER NOT NULL DEFAULT 0,
  spent_ms INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'queued',
  last_feedback TEXT NOT NULL DEFAULT '',
  result_json TEXT NOT NULL DEFAULT '',
  quality_json TEXT NOT NULL DEFAULT '{}',
  lease_until INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ark_completion_owner_created ON ark_completion_jobs(owner,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ark_completion_status ON ark_completion_jobs(status,updated_at DESC);
CREATE TABLE IF NOT EXISTS ark_completion_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id TEXT NOT NULL,
  owner TEXT NOT NULL,
  number INTEGER NOT NULL,
  status TEXT NOT NULL,
  used_model TEXT NOT NULL DEFAULT '',
  feedback TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  FOREIGN KEY(job_id) REFERENCES ark_completion_jobs(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ark_completion_attempt_unique ON ark_completion_attempts(job_id,number);
