-- 0006_session_setup_profiles: a custom setup profile belongs to one session.
-- setup_profiles.session_id: the session in which the profile was made; the profile is deleted with
-- that session. Rows from before this migration belong to no session (NULL): no session lists, reads,
-- applies or changes them. Names are unique per session and device model, ignoring case.

ALTER TABLE setup_profiles ADD COLUMN session_id TEXT REFERENCES sessions (id) ON DELETE CASCADE;

DROP INDEX setup_profiles_device_name_idx;

CREATE UNIQUE INDEX setup_profiles_session_device_name_idx
  ON setup_profiles (session_id, device_id, lower(name));
