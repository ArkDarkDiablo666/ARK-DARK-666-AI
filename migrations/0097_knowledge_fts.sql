-- Optional after deploying the V97 Worker. Run once on the existing D1.
-- No existing source rows are changed. Rebuild scans existing chunks, so
-- use an off-peak window on large databases. V97 falls back if FTS is absent.
CREATE VIRTUAL TABLE IF NOT EXISTS ark97_chunks_fts USING fts5(content, content='ark66_chunks', content_rowid='rowid', tokenize='unicode61 remove_diacritics 2');
CREATE TRIGGER IF NOT EXISTS ark97_chunks_fts_insert AFTER INSERT ON ark66_chunks BEGIN
  INSERT INTO ark97_chunks_fts(rowid,content) VALUES(new.rowid,new.content);
END;
CREATE TRIGGER IF NOT EXISTS ark97_chunks_fts_delete AFTER DELETE ON ark66_chunks BEGIN
  INSERT INTO ark97_chunks_fts(ark97_chunks_fts,rowid,content) VALUES('delete',old.rowid,old.content);
END;
CREATE TRIGGER IF NOT EXISTS ark97_chunks_fts_update AFTER UPDATE OF content ON ark66_chunks BEGIN
  INSERT INTO ark97_chunks_fts(ark97_chunks_fts,rowid,content) VALUES('delete',old.rowid,old.content);
  INSERT INTO ark97_chunks_fts(rowid,content) VALUES(new.rowid,new.content);
END;
INSERT INTO ark97_chunks_fts(ark97_chunks_fts) VALUES('rebuild');
