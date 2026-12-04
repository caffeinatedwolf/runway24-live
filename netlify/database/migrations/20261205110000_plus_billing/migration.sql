-- Runway 24 Plus billing: remember whether the free trial was used, and the Stripe subscription.
ALTER TABLE users ADD COLUMN IF NOT EXISTS trial_used BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_subscription TEXT;
CREATE INDEX IF NOT EXISTS users_stripe_customer ON users (stripe_customer);
-- Stripe events already handled (webhooks can arrive more than once)
CREATE TABLE IF NOT EXISTS stripe_events (id TEXT PRIMARY KEY, type TEXT, at TIMESTAMPTZ NOT NULL DEFAULT NOW());
