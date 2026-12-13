-- Configurações locais da máquina (antes em JSON em ~/.config/orch).
CREATE TABLE IF NOT EXISTS machine_settings (
  key TEXT PRIMARY KEY NOT NULL,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);