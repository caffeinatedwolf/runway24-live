-- Plus members can log a sighting by hand (one our recorder missed). These are marked, earn no points and
-- don't count towards badges, collections, levels, Wrapped or leaderboards.
ALTER TABLE sightings ADD COLUMN IF NOT EXISTS manual BOOLEAN NOT NULL DEFAULT FALSE;
