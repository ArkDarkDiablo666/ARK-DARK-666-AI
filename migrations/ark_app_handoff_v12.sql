-- ARK_APP_HANDOFF_V12: encrypted one-time Android login envelope only.
CREATE TABLE IF NOT EXISTS ark_app_handoff_v12 (
 state TEXT PRIMARY KEY NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('admin','user')),
 verifier TEXT NOT NULL,
 iv TEXT NOT NULL,
 payload TEXT NOT NULL,
 expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ark_app_handoff_v12_expires ON ark_app_handoff_v12(expires_at);
