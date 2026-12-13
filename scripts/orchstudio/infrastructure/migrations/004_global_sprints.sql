-- Sprints compartilhados entre projetos no banco do terminal (~/.config/orch/orch.db).
CREATE TABLE IF NOT EXISTS sprints (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  goal TEXT NOT NULL DEFAULT '',
  off_days TEXT NOT NULL DEFAULT '[]',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT '',
  closed_at TEXT NOT NULL DEFAULT '',
  closed_by TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS sprints_start ON sprints (start_date);