-- Projetos abertos no Orch Studio (antes em projects.json).
CREATE TABLE IF NOT EXISTS open_projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL UNIQUE,
  opened_at REAL NOT NULL DEFAULT 0,
  owner TEXT NOT NULL DEFAULT '',
  owner_name TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS open_projects_opened ON open_projects (opened_at DESC);