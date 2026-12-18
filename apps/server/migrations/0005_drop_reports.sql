-- 0005_drop_reports: the reports table is removed. Nothing ever wrote to it: a 12-lead
-- record lives in the event log (device action `twelveLeadAcquired`) and a transmitted report is
-- the device action `reportTransmitted`. Dropping the table also drops its index
-- reports_session_id_idx.

DROP TABLE reports;
