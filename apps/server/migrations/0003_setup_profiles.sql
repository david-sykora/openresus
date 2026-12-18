-- 0003_setup_profiles: named custom profiles and the session default per model.
-- setup_profiles: base_profile_id (the profile it was made from), created_at and updated_at
-- (ISO 8601 UTC with millisecond precision). Names are unique per device model, ignoring case.
-- sessions.default_setup_profiles: JSON object device id -> profile id; {} when none.

ALTER TABLE setup_profiles ADD COLUMN base_profile_id TEXT;
ALTER TABLE setup_profiles ADD COLUMN created_at TEXT;
ALTER TABLE setup_profiles ADD COLUMN updated_at TEXT;

CREATE UNIQUE INDEX setup_profiles_device_name_idx ON setup_profiles (device_id, lower(name));

ALTER TABLE sessions ADD COLUMN default_setup_profiles TEXT NOT NULL DEFAULT '{}';
