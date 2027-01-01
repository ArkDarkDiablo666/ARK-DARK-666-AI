-- V102: additive, rerunnable, no changes to existing tables or user quotas.
CREATE TABLE IF NOT EXISTS ark102_runs (
 owner TEXT NOT NULL,id TEXT NOT NULL,created INTEGER NOT NULL,updated INTEGER NOT NULL,
 rev INTEGER NOT NULL DEFAULT 0,status TEXT NOT NULL,lease INTEGER NOT NULL DEFAULT 0,
 background INTEGER NOT NULL DEFAULT 0,state TEXT NOT NULL,PRIMARY KEY(owner,id)
);
CREATE INDEX IF NOT EXISTS ark102_runs_queue ON ark102_runs(owner,background,status,updated);
CREATE TABLE IF NOT EXISTS ark102_lessons (
 owner TEXT NOT NULL,id TEXT NOT NULL,created INTEGER NOT NULL,run_id TEXT NOT NULL,
 commit_sha TEXT NOT NULL,evidence TEXT NOT NULL,lesson TEXT NOT NULL,
 PRIMARY KEY(owner,id),UNIQUE(owner,run_id,commit_sha)
);
CREATE TABLE IF NOT EXISTS ark102_skill_versions (
 owner TEXT NOT NULL,skill_id TEXT NOT NULL,version TEXT NOT NULL,created INTEGER NOT NULL,
 state TEXT NOT NULL,manifest TEXT NOT NULL,evaluation TEXT,lease_until INTEGER NOT NULL DEFAULT 0,revision INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(owner,skill_id,version)
);
CREATE TABLE IF NOT EXISTS ark102_model_health (
 scope TEXT NOT NULL,model TEXT NOT NULL,format TEXT NOT NULL,
 updated INTEGER NOT NULL,successes INTEGER NOT NULL DEFAULT 0,failures INTEGER NOT NULL DEFAULT 0,
 consecutive INTEGER NOT NULL DEFAULT 0,open_until INTEGER NOT NULL DEFAULT 0,mean_ms REAL NOT NULL DEFAULT 0,
 PRIMARY KEY(scope,model,format)
);
