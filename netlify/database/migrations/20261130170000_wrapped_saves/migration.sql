-- My Wrapped: a frozen copy of each person's year, kept once they've opened it in the Wrapped season.
CREATE TABLE IF NOT EXISTS wrapped_saves (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  year     INTEGER NOT NULL,
  data     JSONB   NOT NULL,
  saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, year)
);
