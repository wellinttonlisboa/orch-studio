-- The journal of the terminals in one indexed table: what developers sent in a terminal and what the agents ran (and
-- the decisions taken) for the cards of every project, so the studio filters, searches, sorts and pages it in SQL.
-- The rows of terminal_commands move here (migrations.py, version 12) and that table is dropped.
CREATE TABLE IF NOT EXISTS journal_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,            -- terminal | activity | decision
  source_key TEXT NOT NULL UNIQUE, -- idempotent sync of the project files
  ts TEXT NOT NULL,
  project TEXT NOT NULL DEFAULT '', -- '' = the home folder
  card TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL,             -- developer | agent
  name TEXT NOT NULL DEFAULT '',
  user_id TEXT NOT NULL DEFAULT '',
  command TEXT NOT NULL DEFAULT '',
  cwd TEXT NOT NULL DEFAULT '',
  terminal TEXT NOT NULL DEFAULT '',
  result TEXT NOT NULL DEFAULT 'sent',
  seconds REAL,
  cost REAL,
  origin TEXT NOT NULL DEFAULT '',
  detail_json TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS journal_entries_ts ON journal_entries (ts, id);
CREATE INDEX IF NOT EXISTS journal_entries_project ON journal_entries (project, ts, id);
CREATE INDEX IF NOT EXISTS journal_entries_card ON journal_entries (project, card, ts, id);
CREATE INDEX IF NOT EXISTS journal_entries_actor ON journal_entries (actor, ts, id);
CREATE INDEX IF NOT EXISTS journal_entries_seconds ON journal_entries (seconds, ts);
CREATE INDEX IF NOT EXISTS journal_entries_cost ON journal_entries (cost, ts);

-- Card titles of each project, for the card filter and the rows.
CREATE TABLE IF NOT EXISTS journal_cards (
  project TEXT NOT NULL, card TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', PRIMARY KEY (project, card));

-- What of each project's files is already in journal_entries (a fingerprint of the card journals and events).
CREATE TABLE IF NOT EXISTS journal_sync (project TEXT PRIMARY KEY, fingerprint TEXT NOT NULL);
