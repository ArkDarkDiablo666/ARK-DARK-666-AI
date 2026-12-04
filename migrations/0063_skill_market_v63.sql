CREATE TABLE IF NOT EXISTS ark_skill_versions_v63 (
 id TEXT PRIMARY KEY, repo TEXT NOT NULL, path TEXT NOT NULL, commit_sha TEXT NOT NULL,
 digest TEXT NOT NULL, license TEXT NOT NULL, display_name TEXT NOT NULL,
 created_at INTEGER NOT NULL, UNIQUE(repo,path,commit_sha)
);
CREATE INDEX IF NOT EXISTS ark_skill_versions_v63_source ON ark_skill_versions_v63(repo,path,created_at);
CREATE TABLE IF NOT EXISTS ark_skill_metrics_v63 (
 id TEXT PRIMARY KEY, ts INTEGER NOT NULL, task TEXT NOT NULL, model TEXT NOT NULL,
 mode TEXT NOT NULL, chars INTEGER NOT NULL, loaded INTEGER NOT NULL, deferred INTEGER NOT NULL,
 calls INTEGER NOT NULL, tok_in INTEGER NOT NULL, tok_cr INTEGER NOT NULL, tok_cw INTEGER NOT NULL,
 tok_out INTEGER NOT NULL, ms INTEGER NOT NULL, ok INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ark_skill_metrics_v63_ts ON ark_skill_metrics_v63(ts);
