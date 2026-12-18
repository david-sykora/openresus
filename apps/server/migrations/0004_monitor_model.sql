-- 0004_monitor_model: the monitor model of a session.
-- sessions.monitor_model: the device id of the monitor model the session uses, 'monitor-l15' until
-- the instructor chooses another one with setMonitorModel. It is kept across reconnects.

ALTER TABLE sessions ADD COLUMN monitor_model TEXT NOT NULL DEFAULT 'monitor-l15';
