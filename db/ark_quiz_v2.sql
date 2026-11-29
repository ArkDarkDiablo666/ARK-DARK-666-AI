-- Isolated tables; safe to rerun. Run against local/staging before remote production.
CREATE TABLE IF NOT EXISTS ark_quiz_v2_config (
 id INTEGER PRIMARY KEY CHECK(id=1), draft_json TEXT, draft_rev INTEGER NOT NULL DEFAULT 0,
 published_rev INTEGER NOT NULL DEFAULT 1, enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)), updated_at INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO ark_quiz_v2_config(id) VALUES(1);
CREATE TABLE IF NOT EXISTS ark_quiz_v2_versions (
 version INTEGER PRIMARY KEY CHECK(version>1), bank_json TEXT NOT NULL, published_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ark_quiz_v2_progress (
 owner TEXT NOT NULL, version INTEGER NOT NULL, revision INTEGER NOT NULL, state_json TEXT NOT NULL, updated_at INTEGER NOT NULL,
 PRIMARY KEY(owner,version)
);
CREATE TABLE IF NOT EXISTS ark_quiz_v2_audit (
 id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT NOT NULL, action TEXT NOT NULL, revision INTEGER NOT NULL, ts INTEGER NOT NULL
);
