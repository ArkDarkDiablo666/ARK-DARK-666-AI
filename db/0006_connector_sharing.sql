
-- Chạy sau db/0005_connectors.sql.
-- Mặc định KHÔNG chia sẻ dịch vụ nào cho User.

CREATE TABLE IF NOT EXISTS connector_sharing (
  provider TEXT PRIMARY KEY NOT NULL,
  shared INTEGER NOT NULL DEFAULT 0
    CHECK (shared IN (0, 1)),
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS connector_selections (
  user_email TEXT NOT NULL,
  provider TEXT NOT NULL,
  selected INTEGER NOT NULL DEFAULT 0
    CHECK (selected IN (0, 1)),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_email, provider)
);

CREATE INDEX IF NOT EXISTS connector_selections_by_user
ON connector_selections(user_email);
