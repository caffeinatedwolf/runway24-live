-- Anonymous visit analytics: one row per page visit, sent by public/track.js when the page is left.
-- No cookies, no IP addresses, no account link. Country comes from Netlify's edge (country code only).
CREATE TABLE IF NOT EXISTS visits (
  id BIGSERIAL PRIMARY KEY,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  page TEXT NOT NULL,            -- home, live, hangar, squawk, compare, aircraft, wrapped, other
  cont BOOLEAN NOT NULL DEFAULT FALSE, -- a later report from the same page visit (events only, not a new visit)
  is_new BOOLEAN,                -- first visit on this browser
  country TEXT,                  -- two-letter code
  tz TEXT,                       -- browser time zone, e.g. America/Denver
  local_hour SMALLINT,
  device TEXT,                   -- phone, tablet, desktop
  referrer TEXT,                 -- other site's host name or utm_source; null when direct
  secs INTEGER,                  -- time the page was on screen
  airports TEXT[] NOT NULL DEFAULT '{}',
  types TEXT[] NOT NULL DEFAULT '{}', -- aircraft types tapped on the map
  taps INTEGER NOT NULL DEFAULT 0,
  features TEXT[] NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS visits_at ON visits (at);
