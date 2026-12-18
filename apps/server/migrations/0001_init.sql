-- 0001_init: sessions, devices, event log, reports and custom setup profiles.
-- Column details: docs/architecture/persistence-and-auth.md.
-- Timestamps are ISO 8601 UTC strings with millisecond precision, so they sort as text.
-- JSON columns hold JSON text; the server validates them with protocol schemas on write and read.

CREATE TABLE sessions (
  id TEXT NOT NULL PRIMARY KEY,
  code TEXT NOT NULL,
  instructor_token_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('idle', 'running', 'paused', 'ended')),
  created_at TEXT NOT NULL,
  last_activity_at TEXT NOT NULL,
  ended_at TEXT,
  seed INTEGER NOT NULL CHECK (seed BETWEEN 0 AND 4294967295),
  scenario_id TEXT,
  allowed_devices TEXT NOT NULL
) STRICT;

-- A code is unique only while its session is not ended; ended sessions keep their code.
CREATE UNIQUE INDEX sessions_active_code_idx ON sessions (code) WHERE status <> 'ended';

CREATE TABLE session_devices (
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  device_instance_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  setup_profile TEXT,
  connected INTEGER NOT NULL CHECK (connected IN (0, 1)),
  PRIMARY KEY (session_id, device_instance_id)
) STRICT;

-- The primary key (session_id, seq) is the index of the log of one session.
CREATE TABLE event_log (
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  seq INTEGER NOT NULL CHECK (seq >= 0),
  session_time_ms INTEGER NOT NULL CHECK (session_time_ms >= 0),
  source TEXT NOT NULL CHECK (source IN ('device', 'instructor', 'server')),
  type TEXT NOT NULL,
  device_instance_id TEXT,
  payload TEXT NOT NULL,
  PRIMARY KEY (session_id, seq)
) STRICT;

CREATE TABLE reports (
  id TEXT NOT NULL PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  device_instance_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('twelveLead', 'eventSummary', 'vitalSigns', 'snapshot', 'continuous')),
  created_at TEXT NOT NULL,
  payload TEXT NOT NULL
) STRICT;

CREATE INDEX reports_session_id_idx ON reports (session_id);

CREATE TABLE setup_profiles (
  id TEXT NOT NULL PRIMARY KEY,
  device_id TEXT NOT NULL,
  name TEXT NOT NULL,
  profile TEXT NOT NULL
) STRICT;
