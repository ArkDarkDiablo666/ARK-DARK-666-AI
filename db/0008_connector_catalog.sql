-- ARK AI V4 dynamic connector catalog. Requires 0005 and 0007.
CREATE TABLE IF NOT EXISTS connector_platforms (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  auth_url TEXT NOT NULL DEFAULT '',
  token_url TEXT NOT NULL DEFAULT '',
  api_base TEXT NOT NULL DEFAULT '',
  scopes TEXT NOT NULL DEFAULT '',
  token_auth TEXT NOT NULL DEFAULT 'body',
  scope_param TEXT NOT NULL DEFAULT 'scope',
  scope_separator TEXT NOT NULL DEFAULT 'space',
  pkce INTEGER NOT NULL DEFAULT 0,
  extra_params TEXT NOT NULL DEFAULT '{}',
  operations TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'draft',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS connector_hidden (
  provider TEXT PRIMARY KEY
);
CREATE INDEX IF NOT EXISTS idx_connector_platform_category ON connector_platforms(category);
