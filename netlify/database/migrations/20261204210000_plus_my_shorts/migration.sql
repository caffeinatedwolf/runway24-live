-- Runway 24 Plus: membership on the account, and "Your own Short" jobs.
-- plus_kind: 'monthly' | 'yearly' | 'founding' (lifetime) | 'comp' (given free). Stripe fills these in later.
ALTER TABLE users ADD COLUMN IF NOT EXISTS plus_kind TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS plus_until TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS founding_no INTEGER UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_customer TEXT;

CREATE TABLE IF NOT EXISTS my_shorts (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  airport TEXT NOT NULL,
  style TEXT NOT NULL DEFAULT 'none',
  theme INTEGER NOT NULL DEFAULT 0,
  name_on_card TEXT,
  status TEXT NOT NULL DEFAULT 'queued', -- queued | rendering | ready | failed
  label TEXT,
  arrivals INTEGER,
  departures INTEGER,
  chunks INTEGER,
  size_bytes INTEGER,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  ready_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS my_shorts_user ON my_shorts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS my_shorts_created ON my_shorts (created_at);
