-- Spotter callsigns (idea #70): built from an approved word plus a two-digit number, shown on the Squawk leaderboard.
ALTER TABLE users ADD COLUMN IF NOT EXISTS callsign TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_callsign_unique ON users (callsign) WHERE callsign IS NOT NULL;
