-- Tabelas locais do terminal (~/.config/orch/orch.db). Idempotente (IF NOT EXISTS).
CREATE TABLE IF NOT EXISTS health_runs (
  id TEXT PRIMARY KEY, ts TEXT, scope TEXT, root TEXT, version TEXT, fingerprint TEXT,
  user_id TEXT, client_id TEXT, blocking INTEGER, warnings INTEGER, fixed INTEGER);
CREATE INDEX IF NOT EXISTS health_runs_latest ON health_runs (scope, root, ts);
CREATE TABLE IF NOT EXISTS health_checks (
  run_id TEXT, key TEXT, name TEXT, ok INTEGER, required INTEGER, detail TEXT, how TEXT, fix TEXT, fixed TEXT,
  PRIMARY KEY (run_id, key));
CREATE TABLE IF NOT EXISTS terminal_commands (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT, root TEXT, terminal TEXT, cwd TEXT, card TEXT, user_id TEXT,
  name TEXT, command TEXT);
CREATE INDEX IF NOT EXISTS terminal_commands_root ON terminal_commands (root, ts);
CREATE TABLE IF NOT EXISTS profiles (
  user_id TEXT PRIMARY KEY, name TEXT, email TEXT, avatar BLOB, avatar_type TEXT, updated TEXT);