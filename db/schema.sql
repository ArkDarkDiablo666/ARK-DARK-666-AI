-- Chạy một lần: wrangler d1 execute <TEN_DB> --file=db/schema.sql
CREATE TABLE IF NOT EXISTS users (
  email TEXT PRIMARY KEY,
  name TEXT,
  sub TEXT,
  picture TEXT,
  first_seen INTEGER,
  last_seen INTEGER
);

CREATE TABLE IF NOT EXISTS usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  user_email TEXT,
  ip TEXT,
  country TEXT,
  ua TEXT,
  task TEXT,
  model TEXT,
  stream INTEGER,
  status INTEGER,
  ok INTEGER,
  ms INTEGER,
  calls INTEGER,
  tok_in INTEGER,
  tok_cr INTEGER,
  tok_cw INTEGER,
  tok_out INTEGER,
  cost_vnd INTEGER
);
CREATE INDEX IF NOT EXISTS idx_usage_ts ON usage(ts);
CREATE INDEX IF NOT EXISTS idx_usage_user_ts ON usage(user_email, ts);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  kind TEXT NOT NULL,
  actor TEXT,
  detail TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts);
