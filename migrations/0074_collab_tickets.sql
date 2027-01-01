-- Chạy trên D1 của Pages. Không chứa hoặc sao chép token Google.
CREATE TABLE IF NOT EXISTS ark74_collab_tickets (
  token_hash TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  document_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ark74_collab_tickets_owner_expiry ON ark74_collab_tickets(owner, expires_at);
CREATE INDEX IF NOT EXISTS ark74_collab_tickets_expiry ON ark74_collab_tickets(expires_at);
