-- ARK_ACTION_COLORS_AI_V23 (idempotent). Run against the D1 database bound as DB.
CREATE TABLE IF NOT EXISTS ark_action_colors (
    name TEXT NOT NULL PRIMARY KEY,
    color TEXT NOT NULL UNIQUE,
    source TEXT NOT NULL DEFAULT 'auto',
    model TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ark_action_color_ai_quota (
    day TEXT NOT NULL PRIMARY KEY,
    used INTEGER NOT NULL DEFAULT 0
);
