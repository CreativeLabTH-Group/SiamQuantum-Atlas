PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS datasets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  summary TEXT,
  description TEXT,
  domain TEXT NOT NULL DEFAULT 'general',
  license TEXT NOT NULL DEFAULT 'CC-BY-4.0',
  visibility TEXT NOT NULL DEFAULT 'public',
  moderation_status TEXT NOT NULL DEFAULT 'approved',
  featured INTEGER NOT NULL DEFAULT 0,
  latest_version TEXT,
  download_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dataset_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dataset_id INTEGER NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
  version_tag TEXT NOT NULL,
  changelog TEXT,
  storage_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  sha256 TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  row_count INTEGER,
  schema_json TEXT,
  created_by TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  UNIQUE(dataset_id, version_tag)
);

CREATE TABLE IF NOT EXISTS benchmarks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  task_type TEXT NOT NULL,
  metric_name TEXT NOT NULL,
  metric_direction TEXT NOT NULL DEFAULT 'desc',
  dataset_id INTEGER REFERENCES datasets(id) ON DELETE SET NULL,
  dataset_version_id INTEGER REFERENCES dataset_versions(id) ON DELETE SET NULL,
  ground_truth_key TEXT,
  scorer_config_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active',
  starts_at TEXT,
  ends_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS benchmark_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  benchmark_id INTEGER NOT NULL REFERENCES benchmarks(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  notes TEXT,
  artifact_key TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  score REAL,
  metrics_json TEXT,
  error_text TEXT,
  evaluated_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_datasets_owner ON datasets(owner_id);
CREATE INDEX IF NOT EXISTS idx_datasets_visibility_status ON datasets(visibility, moderation_status, created_at);
CREATE INDEX IF NOT EXISTS idx_datasets_domain ON datasets(domain);
CREATE INDEX IF NOT EXISTS idx_dataset_versions_dataset ON dataset_versions(dataset_id, created_at);
CREATE INDEX IF NOT EXISTS idx_benchmarks_status ON benchmarks(status, created_at);
CREATE INDEX IF NOT EXISTS idx_benchmarks_dataset ON benchmarks(dataset_id);
CREATE INDEX IF NOT EXISTS idx_benchmark_submissions_board ON benchmark_submissions(benchmark_id, status, score, created_at);
CREATE INDEX IF NOT EXISTS idx_benchmark_submissions_user ON benchmark_submissions(user_id, created_at);
