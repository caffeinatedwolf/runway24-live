-- Daily Challenge results for signed-in spotters (one try per day). Anonymous players keep theirs in the browser.
CREATE TABLE IF NOT EXISTS quiz_results (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day        DATE    NOT NULL,
  score      INTEGER NOT NULL,
  answers    JSONB   NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, day)
);
CREATE INDEX IF NOT EXISTS quiz_results_day ON quiz_results (day, score DESC, created_at);
