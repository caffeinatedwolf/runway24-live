-- My Hangar: accounts, email sign-in links and sightings.
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  provider TEXT NOT NULL DEFAULT 'email',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login TIMESTAMPTZ
);

CREATE TABLE login_tokens (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  next_url TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ
);

CREATE TABLE sightings (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  airport TEXT NOT NULL,
  hex TEXT NOT NULL,
  reg TEXT,
  type TEXT,
  callsign TEXT,
  airline TEXT,
  military BOOLEAN NOT NULL DEFAULT FALSE,
  seen_at TIMESTAMPTZ NOT NULL,
  rarity INTEGER NOT NULL DEFAULT 0,
  rarity_label TEXT,
  has_photo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX sightings_user_seen ON sightings (user_id, seen_at DESC);
CREATE INDEX sightings_user_hex ON sightings (user_id, hex);
