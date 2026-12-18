-- 0002_session_devices: a label and a removal mark for the devices of a session.
-- label: the name the instructor gave the device, NULL for none (1 to 40 characters).
-- removed_at: ISO 8601 UTC timestamp (millisecond precision) of the removal, NULL while the device is part of the session.
-- A removed row is kept, so the same browser tab cannot join the session again as a new instance.

ALTER TABLE session_devices ADD COLUMN label TEXT CHECK (label IS NULL OR length(label) BETWEEN 1 AND 40);
ALTER TABLE session_devices ADD COLUMN removed_at TEXT;
