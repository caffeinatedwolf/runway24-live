-- "Send me news": members choose to get occasional update emails. Off unless they tick it.
ALTER TABLE users ADD COLUMN news_opt_in BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN news_opt_at TIMESTAMPTZ;
