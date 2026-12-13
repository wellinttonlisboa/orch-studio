-- Dono obrigatório, remoção lógica e dono imutável em open_projects.
-- Linhas com owner vazio devem ser corrigidas em Python antes deste script (run_migrations).

PRAGMA foreign_keys=OFF;

CREATE TABLE open_projects_new (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL UNIQUE,
  opened_at REAL NOT NULL DEFAULT 0,
  owner TEXT NOT NULL CHECK (trim(owner) <> ''),
  owner_name TEXT NOT NULL DEFAULT '',
  removed_at REAL
);

INSERT INTO open_projects_new (id, name, path, opened_at, owner, owner_name, removed_at)
SELECT
  id,
  name,
  path,
  opened_at,
  lower(trim(owner)),
  coalesce(owner_name, ''),
  NULL
FROM open_projects;

DROP TABLE open_projects;

ALTER TABLE open_projects_new RENAME TO open_projects;

CREATE INDEX IF NOT EXISTS open_projects_opened ON open_projects (opened_at DESC);
CREATE INDEX IF NOT EXISTS open_projects_path_active ON open_projects (path) WHERE removed_at IS NULL;

CREATE TRIGGER open_projects_owner_immutable
BEFORE UPDATE OF owner ON open_projects
FOR EACH ROW
WHEN lower(trim(NEW.owner)) <> lower(trim(OLD.owner))
BEGIN
  SELECT RAISE(ABORT, 'open_projects.owner is immutable');
END;

PRAGMA foreign_keys=ON;