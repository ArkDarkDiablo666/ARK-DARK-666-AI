-- Apply to the same D1 as V65. No destructive operations.
CREATE TABLE IF NOT EXISTS ark66_jobs(id TEXT PRIMARY KEY,owner TEXT NOT NULL,project_id TEXT NOT NULL DEFAULT '',title TEXT NOT NULL,brief TEXT NOT NULL,model TEXT NOT NULL,kind TEXT NOT NULL,status TEXT NOT NULL,step INTEGER NOT NULL DEFAULT 0,results TEXT NOT NULL DEFAULT '[]',run_id TEXT NOT NULL DEFAULT '',error TEXT NOT NULL DEFAULT '',updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ark66_jobs_owner ON ark66_jobs(owner,updated DESC);
CREATE TABLE IF NOT EXISTS ark66_quota(owner TEXT NOT NULL,day INTEGER NOT NULL,kind TEXT NOT NULL,n INTEGER NOT NULL,PRIMARY KEY(owner,day,kind));
CREATE TABLE IF NOT EXISTS ark66_chunks(id TEXT PRIMARY KEY,owner TEXT NOT NULL,project_id TEXT NOT NULL,file_id TEXT NOT NULL,rev INTEGER NOT NULL,part INTEGER NOT NULL,content TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ark66_chunks_project ON ark66_chunks(owner,project_id,file_id,rev);
CREATE TABLE IF NOT EXISTS ark66_edges(id TEXT PRIMARY KEY,owner TEXT NOT NULL,project_id TEXT NOT NULL,subject TEXT NOT NULL,relation TEXT NOT NULL,object TEXT NOT NULL,source TEXT NOT NULL DEFAULT '',created INTEGER NOT NULL,UNIQUE(owner,project_id,subject,relation,object));
CREATE INDEX IF NOT EXISTS ark66_edges_project ON ark66_edges(owner,project_id);
CREATE TABLE IF NOT EXISTS ark66_artifacts(id TEXT PRIMARY KEY,owner TEXT NOT NULL,name TEXT NOT NULL,content TEXT NOT NULL,rev INTEGER NOT NULL DEFAULT 1,updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ark66_members(id TEXT NOT NULL,email TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('read','write')),PRIMARY KEY(id,email));
CREATE INDEX IF NOT EXISTS ark66_members_email ON ark66_members(email);
CREATE TABLE IF NOT EXISTS ark66_revisions(id TEXT NOT NULL,rev INTEGER NOT NULL,content TEXT NOT NULL,actor TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(id,rev));
