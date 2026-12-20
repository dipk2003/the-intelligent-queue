CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS services (id TEXT PRIMARY KEY, name TEXT NOT NULL, duration_minutes INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS stations (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL,
  paused INTEGER NOT NULL DEFAULT 0 CHECK(paused IN (0,1)), version INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS station_capabilities (
  station_id TEXT NOT NULL REFERENCES stations(id), service_id TEXT NOT NULL REFERENCES services(id),
  PRIMARY KEY(station_id, service_id)
);
CREATE TABLE IF NOT EXISTS visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT, token TEXT NOT NULL,
  service_id TEXT NOT NULL REFERENCES services(id), type TEXT NOT NULL CHECK(type IN ('walk_in','appointment')),
  checked_in_at INTEGER NOT NULL, appointment_at INTEGER, eligible_at INTEGER NOT NULL,
  urgent INTEGER NOT NULL CHECK(urgent IN (0,1)), status TEXT NOT NULL CHECK(status IN ('waiting','in_service','done')),
  station_id TEXT REFERENCES stations(id), started_at INTEGER, completed_at INTEGER, reason TEXT NOT NULL DEFAULT '',
  CHECK((status = 'waiting' AND station_id IS NULL AND started_at IS NULL AND completed_at IS NULL)
    OR (status = 'in_service' AND station_id IS NOT NULL AND started_at IS NOT NULL AND completed_at IS NULL)
    OR (status = 'done' AND station_id IS NOT NULL AND started_at IS NOT NULL AND completed_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_visit_per_station ON visits(station_id) WHERE status='in_service';
CREATE UNIQUE INDEX IF NOT EXISTS one_active_token ON visits(token) WHERE status != 'done';
CREATE INDEX IF NOT EXISTS waiting_candidates ON visits(status, service_id, eligible_at);
CREATE TABLE IF NOT EXISTS queue_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, action TEXT NOT NULL,
  visit_id INTEGER REFERENCES visits(id), station_id TEXT REFERENCES stations(id), reason TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS recent_events ON queue_events(at DESC, id DESC);
INSERT OR IGNORE INTO metadata VALUES ('schema_version','1');
