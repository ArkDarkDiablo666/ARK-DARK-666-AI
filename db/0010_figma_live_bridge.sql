
CREATE TABLE IF NOT EXISTS figma_live_sessions (
    id TEXT PRIMARY KEY,
    owner_email TEXT NOT NULL,
    file_key TEXT NOT NULL,
    pair_hash TEXT NOT NULL,
    plugin_hash TEXT,
    state TEXT NOT NULL DEFAULT 'pairing',
    created_at INTEGER NOT NULL,
    pair_expires_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    last_seen INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_figma_live_owner
ON figma_live_sessions(owner_email, expires_at);

CREATE INDEX IF NOT EXISTS idx_figma_live_pair
ON figma_live_sessions(
    pair_hash, state, pair_expires_at
);

CREATE TABLE IF NOT EXISTS figma_live_jobs (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    owner_email TEXT NOT NULL,
    action TEXT NOT NULL,
    args_json TEXT NOT NULL,
    state TEXT NOT NULL,
    result_json TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_figma_live_queue
ON figma_live_jobs(session_id, state, created_at);

CREATE INDEX IF NOT EXISTS idx_figma_live_jobs_owner
ON figma_live_jobs(owner_email, created_at);
