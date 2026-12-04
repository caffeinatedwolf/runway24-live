-- Birthday Short (Runway 24 Plus): day and month only (never the year), and the airport to film.
ALTER TABLE users ADD COLUMN IF NOT EXISTS birthday_day SMALLINT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS birthday_month SMALLINT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS birthday_airport TEXT;
