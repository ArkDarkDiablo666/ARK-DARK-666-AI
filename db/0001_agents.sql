-- Agent do admin tự tạo (persona + công cụ + model ép buộc), áp dụng theo tab, không cần sửa code.
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tasks TEXT NOT NULL DEFAULT 'chat',
  enabled INTEGER NOT NULL DEFAULT 1,
  is_default INTEGER NOT NULL DEFAULT 0,
  persona TEXT NOT NULL DEFAULT '',
  tools TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_agents_tasks ON agents(tasks);