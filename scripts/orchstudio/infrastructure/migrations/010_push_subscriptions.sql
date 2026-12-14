CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth_key TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_device ON push_subscriptions (device_id);

CREATE TABLE IF NOT EXISTS push_deliveries (
  notification_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  PRIMARY KEY (notification_id, device_id)
);