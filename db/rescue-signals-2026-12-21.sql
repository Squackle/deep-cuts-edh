-- Weekly Rescue engagement counts (owner-approved Dec 21 2026: "Small table").
-- One row per report, kind and UTC day. No visitor, IP, device or account data.
-- Rollback: db/rescue-signals-2026-12-21.rollback.sql (nothing else reads it).
CREATE TABLE IF NOT EXISTS rescue_signals (
 report_date TEXT NOT NULL CHECK(length(report_date)=10),
 kind TEXT NOT NULL CHECK(kind IN ('read','share','moxgate')),
 day TEXT NOT NULL CHECK(length(day)=10),
 count INTEGER NOT NULL DEFAULT 0 CHECK(count>=0),
 PRIMARY KEY(report_date,kind,day)
) WITHOUT ROWID;
