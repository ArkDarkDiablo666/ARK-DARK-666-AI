-- Additive status mirror only. It cannot authorize or run upgrades.
CREATE TABLE IF NOT EXISTS ark105_upgrade_status (
 owner TEXT NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL,
 phase TEXT NOT NULL, observed INTEGER NOT NULL, received INTEGER NOT NULL,
 status_json TEXT NOT NULL, PRIMARY KEY(owner,id)
);
CREATE INDEX IF NOT EXISTS ark105_upgrade_recent ON ark105_upgrade_status(owner,received);
