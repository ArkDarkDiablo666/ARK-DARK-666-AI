-- Additive, no alteration of existing user data or quotas.
CREATE TABLE IF NOT EXISTS ark103_improvements (
 owner TEXT NOT NULL, id TEXT NOT NULL, task TEXT NOT NULL, severity TEXT NOT NULL,
 evidence TEXT NOT NULL, recommendation TEXT NOT NULL, first_seen INTEGER NOT NULL,
 last_seen INTEGER NOT NULL, observations INTEGER NOT NULL DEFAULT 1,
 state TEXT NOT NULL DEFAULT 'open', revision INTEGER NOT NULL DEFAULT 0,
 resolution TEXT NOT NULL DEFAULT '', PRIMARY KEY(owner,id)
);
CREATE INDEX IF NOT EXISTS ark103_queue ON ark103_improvements(owner,state,last_seen);
CREATE TABLE IF NOT EXISTS ark103_monitor_ticks (
 owner TEXT NOT NULL, bucket INTEGER NOT NULL, created INTEGER NOT NULL,
 PRIMARY KEY(owner,bucket)
);
CREATE TABLE IF NOT EXISTS ark103_benchmarks (
 owner TEXT NOT NULL,id TEXT NOT NULL,dataset TEXT NOT NULL,dataset_sha TEXT NOT NULL,
 created INTEGER NOT NULL,updated INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 0,
 state TEXT NOT NULL DEFAULT 'queued',lease INTEGER NOT NULL DEFAULT 0,
 results TEXT NOT NULL DEFAULT '[]',PRIMARY KEY(owner,id)
);
CREATE INDEX IF NOT EXISTS ark103_bench_recent ON ark103_benchmarks(owner,updated);
