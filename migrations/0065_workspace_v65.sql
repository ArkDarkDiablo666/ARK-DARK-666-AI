-- ARK workspace v65: all records are owner scoped. Apply explicitly to existing D1.
CREATE TABLE IF NOT EXISTS ark65_projects(id TEXT PRIMARY KEY,owner TEXT NOT NULL,name TEXT NOT NULL,notes TEXT NOT NULL DEFAULT '',updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ark65_projects_owner ON ark65_projects(owner,updated DESC);
CREATE TABLE IF NOT EXISTS ark65_files(id TEXT PRIMARY KEY,owner TEXT NOT NULL,project_id TEXT NOT NULL,name TEXT NOT NULL,content TEXT NOT NULL,rev INTEGER NOT NULL DEFAULT 1,updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ark65_files_owner ON ark65_files(owner,project_id,updated DESC);
CREATE TABLE IF NOT EXISTS ark65_versions(file_id TEXT NOT NULL,owner TEXT NOT NULL,rev INTEGER NOT NULL,content TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(file_id,rev));
CREATE TABLE IF NOT EXISTS ark65_jobs(id TEXT PRIMARY KEY,owner TEXT NOT NULL,project_id TEXT NOT NULL DEFAULT '',title TEXT NOT NULL,brief TEXT NOT NULL,model TEXT NOT NULL,kind TEXT NOT NULL,status TEXT NOT NULL,step INTEGER NOT NULL DEFAULT 0,results TEXT NOT NULL DEFAULT '[]',lease TEXT,lease_until INTEGER NOT NULL DEFAULT 0,error TEXT NOT NULL DEFAULT '',updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ark65_jobs_owner ON ark65_jobs(owner,updated DESC);
CREATE TABLE IF NOT EXISTS ark65_schedules(id TEXT PRIMARY KEY,owner TEXT NOT NULL,query TEXT NOT NULL,kind TEXT NOT NULL,interval_ms INTEGER NOT NULL,next_at INTEGER NOT NULL,enabled INTEGER NOT NULL DEFAULT 1,status TEXT NOT NULL DEFAULT 'waiting',lease TEXT,lease_until INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL,result TEXT NOT NULL DEFAULT '{}');
CREATE INDEX IF NOT EXISTS ark65_schedule_due ON ark65_schedules(enabled,next_at);
CREATE INDEX IF NOT EXISTS ark65_schedule_owner ON ark65_schedules(owner,updated DESC);
