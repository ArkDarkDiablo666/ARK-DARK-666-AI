-- ARK V12 audit storage. Apply only if ark_activity is not yet present.
-- If the table already exists, it is reused as-is; existing records remain untouched.
CREATE TABLE IF NOT EXISTS ark_activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('request_user','request_system','log_user','log_system')),
  actor TEXT, action TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok','error','pending','cancelled','attempt','skipped')),
  trace_id TEXT, duration_ms INTEGER, detail TEXT NOT NULL DEFAULT '{}');
CREATE INDEX IF NOT EXISTS idx_ark_activity_category_ts ON ark_activity(category,ts DESC,id DESC);
CREATE INDEX IF NOT EXISTS idx_ark_activity_actor_ts ON ark_activity(actor,ts DESC);
