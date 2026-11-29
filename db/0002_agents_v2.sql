-- Agent v2: nhiều agent phối hợp, skill, công cụ tuỳ biến, tham số suy luận, bộ nhớ, nhật ký chạy.
-- CHẠY MỘT LẦN (ALTER TABLE ADD COLUMN của SQLite không chạy lại được):
--   wrangler d1 execute <TEN_DB> --remote --file=migrations/0002_agents_v2.sql
-- Bảng agents gốc (0001) giữ nguyên, chỉ thêm cột có mặc định nên dữ liệu cũ vẫn chạy y như trước.

ALTER TABLE agents ADD COLUMN description TEXT    NOT NULL DEFAULT '';        -- mô tả ngắn để agent điều phối biết giao việc gì
ALTER TABLE agents ADD COLUMN params      TEXT    NOT NULL DEFAULT '';        -- JSON tham số suy luận: temperature, top_p, top_k, max_tokens, thinking_budget, reasoning_effort, stop...
ALTER TABLE agents ADD COLUMN skills      TEXT    NOT NULL DEFAULT '';        -- id skill, cách nhau bằng dấu phẩy; "all" = mọi skill đang bật; rỗng = không dùng skill
ALTER TABLE agents ADD COLUMN role        TEXT    NOT NULL DEFAULT 'solo';    -- solo | orchestrator (được giao việc cho agent khác) | worker (agent chuyên trách)
ALTER TABLE agents ADD COLUMN delegates   TEXT    NOT NULL DEFAULT '';        -- id agent con mà orchestrator được gọi; "all" = mọi worker đang bật
ALTER TABLE agents ADD COLUMN max_steps   INTEGER NOT NULL DEFAULT 0;         -- số vòng công cụ tối đa; 0 = KHÔNG giới hạn

-- Skill: gói hướng dẫn dùng lại được. Agent chỉ thấy tên + mô tả, gọi use_skill mới nạp nội dung đầy đủ (đỡ tốn token).
CREATE TABLE IF NOT EXISTS skills (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL UNIQUE,                 -- slug: chữ thường, số, gạch
  description  TEXT NOT NULL DEFAULT '',             -- khi nào nên dùng skill này
  instructions TEXT NOT NULL DEFAULT '',             -- nội dung đầy đủ (markdown)
  enabled      INTEGER NOT NULL DEFAULT 1,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);

-- Công cụ tuỳ biến do admin khai báo: gọi một webhook/API ngoài. Agent thấy tên x_<name>.
CREATE TABLE IF NOT EXISTS custom_tools (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,                  -- slug, agent gọi là x_<name>
  label       TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  props       TEXT NOT NULL DEFAULT '{}',            -- JSON: {"tham_so":{"type":"string","description":"..."}}
  required    TEXT NOT NULL DEFAULT '',              -- tên tham số bắt buộc, cách nhau bằng dấu phẩy
  url         TEXT NOT NULL,                         -- có thể chứa {tham_so}
  method      TEXT NOT NULL DEFAULT 'GET',           -- GET | POST
  headers     TEXT NOT NULL DEFAULT '{}',            -- JSON header (ví dụ khoá API); chỉ admin đọc được
  enabled     INTEGER NOT NULL DEFAULT 1,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

-- Bộ nhớ lâu dài theo (agent, người dùng), do công cụ memory_save / memory_recall ghi.
CREATE TABLE IF NOT EXISTS agent_memory (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  agent_id   TEXT NOT NULL,
  user_email TEXT NOT NULL,
  key        TEXT NOT NULL,
  value      TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (agent_id, user_email, key)
);

-- Nhật ký mỗi lần orchestrator giao việc cho agent con (để xem cây phối hợp ở trang quản trị).
CREATE TABLE IF NOT EXISTS agent_runs (
  id         TEXT PRIMARY KEY,
  parent_id  TEXT NOT NULL DEFAULT '',               -- agent điều phối
  agent_id   TEXT NOT NULL,                          -- agent con
  depth      INTEGER NOT NULL DEFAULT 0,
  task       TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'ok',             -- ok | err
  ms         INTEGER NOT NULL DEFAULT 0,
  user_email TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agents_role    ON agents(role);
CREATE INDEX IF NOT EXISTS idx_memory_lookup  ON agent_memory(agent_id, user_email);
CREATE INDEX IF NOT EXISTS idx_runs_created   ON agent_runs(created_at);
