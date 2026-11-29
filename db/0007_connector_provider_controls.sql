
-- ARK AI Connector V3
-- Admin bật/tắt nhà cung cấp.
-- Mỗi User đăng nhập OAuth riêng.
-- Chạy sau db/0005_connectors.sql.

CREATE TABLE IF NOT EXISTS connector_provider_settings (
  provider TEXT PRIMARY KEY NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0
    CHECK (enabled IN (0, 1)),
  updated_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO connector_provider_settings
  (provider, enabled, updated_at)
VALUES
  ('gmail', 0, 0),
  ('drive', 0, 0),
  ('docs', 0, 0),
  ('figma', 0, 0);
