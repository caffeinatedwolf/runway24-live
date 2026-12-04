-- Plus smart alerts: which airports a member wants go-around and diversion emails for.
CREATE TABLE IF NOT EXISTS plus_alerts (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  airport TEXT NOT NULL,
  goarounds BOOLEAN NOT NULL DEFAULT TRUE,
  diversions BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (user_id, airport)
);
