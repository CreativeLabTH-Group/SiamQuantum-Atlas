PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS competition_participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  benchmark_id INTEGER NOT NULL REFERENCES benchmarks(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
  team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
  joined_at TEXT NOT NULL,
  UNIQUE(benchmark_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_competition_participants_benchmark ON competition_participants(benchmark_id, joined_at);
CREATE INDEX IF NOT EXISTS idx_competition_participants_user ON competition_participants(user_id, joined_at);
