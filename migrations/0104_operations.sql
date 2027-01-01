-- Additive, owner scoped; machine evidence is separate from operator judgement.
CREATE TABLE IF NOT EXISTS ark104_ci_receipts (
 owner TEXT NOT NULL, id TEXT NOT NULL, repository TEXT NOT NULL,
 head_sha TEXT NOT NULL, base_sha TEXT NOT NULL, pr INTEGER NOT NULL,
 run_id TEXT NOT NULL, attempt INTEGER NOT NULL, observed INTEGER NOT NULL,
 received INTEGER NOT NULL, evidence TEXT NOT NULL,
 PRIMARY KEY(owner,id), UNIQUE(owner,repository,run_id,attempt)
);
CREATE INDEX IF NOT EXISTS ark104_ci_recent ON ark104_ci_receipts(owner,received);
CREATE TABLE IF NOT EXISTS ark104_verified_lessons (
 owner TEXT NOT NULL, receipt_id TEXT NOT NULL, lesson TEXT NOT NULL,
 created INTEGER NOT NULL, PRIMARY KEY(owner,receipt_id)
);
CREATE TABLE IF NOT EXISTS ark104_release_events (
 owner TEXT NOT NULL, id TEXT NOT NULL, receipt_id TEXT NOT NULL,
 environment TEXT NOT NULL, deployment_id TEXT NOT NULL, state TEXT NOT NULL,
 created INTEGER NOT NULL, evidence TEXT NOT NULL, PRIMARY KEY(owner,id)
);
CREATE INDEX IF NOT EXISTS ark104_release_recent ON ark104_release_events(owner,environment,created);
