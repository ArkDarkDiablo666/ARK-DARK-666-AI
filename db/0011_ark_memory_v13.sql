CREATE TABLE IF NOT EXISTS ark_mem_conversations (
 owner TEXT NOT NULL, conv_id TEXT NOT NULL, title TEXT NOT NULL,
 snapshot_json TEXT NOT NULL, updated_at INTEGER NOT NULL,
 PRIMARY KEY(owner,conv_id)
);
CREATE INDEX IF NOT EXISTS idx_ark_mem_conv_time ON ark_mem_conversations(owner,updated_at DESC);
CREATE TABLE IF NOT EXISTS ark_mem_docs (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 owner TEXT NOT NULL, project_id TEXT NOT NULL DEFAULT '',
 conv_id TEXT NOT NULL DEFAULT '', doc_key TEXT NOT NULL,
 kind TEXT NOT NULL, content TEXT NOT NULL, updated_at INTEGER NOT NULL,
 vector_indexed_at INTEGER NOT NULL DEFAULT 0,
 UNIQUE(owner,doc_key)
);
CREATE INDEX IF NOT EXISTS idx_ark_mem_docs_unindexed ON ark_mem_docs(owner,vector_indexed_at,id);
CREATE INDEX IF NOT EXISTS idx_ark_mem_docs_owner ON ark_mem_docs(owner,project_id,updated_at DESC);
CREATE VIRTUAL TABLE IF NOT EXISTS ark_mem_fts USING fts5(content, content='ark_mem_docs',content_rowid='id',tokenize='unicode61 remove_diacritics 2');
CREATE TRIGGER IF NOT EXISTS ark_mem_ai AFTER INSERT ON ark_mem_docs BEGIN
 INSERT INTO ark_mem_fts(rowid,content) VALUES(new.id,new.content);
END;
CREATE TRIGGER IF NOT EXISTS ark_mem_ad AFTER DELETE ON ark_mem_docs BEGIN
 INSERT INTO ark_mem_fts(ark_mem_fts,rowid,content) VALUES('delete',old.id,old.content);
END;
CREATE TRIGGER IF NOT EXISTS ark_mem_au AFTER UPDATE ON ark_mem_docs BEGIN
 INSERT INTO ark_mem_fts(ark_mem_fts,rowid,content) VALUES('delete',old.id,old.content);
 INSERT INTO ark_mem_fts(rowid,content) VALUES(new.id,new.content);
END;
CREATE TABLE IF NOT EXISTS ark_mem_projects (
 owner TEXT NOT NULL, project_id TEXT NOT NULL, state_json TEXT NOT NULL,
 updated_at INTEGER NOT NULL, PRIMARY KEY(owner,project_id)
);
CREATE TABLE IF NOT EXISTS ark_mem_tasks (
 owner TEXT NOT NULL, project_id TEXT NOT NULL, task_id TEXT NOT NULL,
 title TEXT NOT NULL, status TEXT NOT NULL, details TEXT NOT NULL DEFAULT '',
 result TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL,
 PRIMARY KEY(owner,project_id,task_id)
);
CREATE INDEX IF NOT EXISTS idx_ark_mem_task_time ON ark_mem_tasks(owner,project_id,updated_at DESC);
