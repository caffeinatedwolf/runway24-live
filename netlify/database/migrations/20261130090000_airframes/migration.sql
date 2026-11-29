-- Aircraft DNA: one row per aircraft, per airport, per local day it was seen in the area.
CREATE TABLE IF NOT EXISTS airframe_days (
  hex         text        NOT NULL,
  airport     text        NOT NULL,
  day         date        NOT NULL,
  reg         text        NOT NULL DEFAULT '',
  type        text        NOT NULL DEFAULT '',
  callsigns   text        NOT NULL DEFAULT '',  -- comma-separated flight callsigns seen that day
  first_seen  timestamptz NOT NULL,
  last_seen   timestamptz NOT NULL,
  arrivals    int         NOT NULL DEFAULT 0,
  departures  int         NOT NULL DEFAULT 0,
  military    boolean     NOT NULL DEFAULT false,
  rarity      int         NOT NULL DEFAULT 0,
  PRIMARY KEY (hex, airport, day)
);
CREATE INDEX IF NOT EXISTS airframe_days_reg ON airframe_days (reg);
CREATE INDEX IF NOT EXISTS airframe_days_day ON airframe_days (day);
