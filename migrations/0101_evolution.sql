-- Additive, idempotent migration. Uses the existing ARK D1; no user data is changed.
CREATE TABLE IF NOT EXISTS ark101_evolution_runs (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  origin TEXT NOT NULL CHECK(origin IN ('manual','cron')),
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  stage INTEGER NOT NULL DEFAULT 0 CHECK(stage BETWEEN 0 AND 3),
  status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','failed','review','cancelled')),
  revision INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  lease_until INTEGER NOT NULL DEFAULT 0,
  advice_attempts INTEGER NOT NULL DEFAULT 0,
  advice_lease_until INTEGER NOT NULL DEFAULT 0,
  checkpoint TEXT NOT NULL DEFAULT '{}',
  error TEXT NOT NULL DEFAULT '',
  PRIMARY KEY(owner,id)
);
CREATE INDEX IF NOT EXISTS ark101_evolution_owner_updated ON ark101_evolution_runs(owner,updated DESC,id DESC);
