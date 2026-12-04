-- V68: archive per checkpoint, backfill V67 events without deleting any existing data.
CREATE TABLE IF NOT EXISTS ark68_agent_events(owner TEXT NOT NULL,job_id TEXT NOT NULL,seq INTEGER NOT NULL,entry TEXT NOT NULL,PRIMARY KEY(owner,job_id,seq));
INSERT OR IGNORE INTO ark68_agent_events(owner,job_id,seq,entry)
SELECT a.owner,a.id,MAX(0,a.turn-json_array_length(a.history))+CAST(e.key AS INTEGER)+1,e.value
FROM ark67_agents a JOIN json_each(a.history) e WHERE json_valid(a.history) AND e.type='object';
