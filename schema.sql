CREATE TABLE IF NOT EXISTS events (
  event_id INTEGER PRIMARY KEY AUTOINCREMENT,
  visitor_id TEXT NOT NULL,
  event_name TEXT NOT NULL,
  event_day TEXT NOT NULL,
  language TEXT NOT NULL,
  event_time TEXT NOT NULL,
  mode TEXT,
  result TEXT,
  guesses INTEGER
);
CREATE INDEX IF NOT EXISTS idx_events_day ON events(event_day);
CREATE INDEX IF NOT EXISTS idx_events_visitor_day ON events(visitor_id, event_day);
CREATE INDEX IF NOT EXISTS idx_events_name_day ON events(event_name, event_day);
