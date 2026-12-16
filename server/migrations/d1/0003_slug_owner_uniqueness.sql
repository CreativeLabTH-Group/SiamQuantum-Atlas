PRAGMA foreign_keys = OFF;

CREATE TABLE datasets_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL,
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
  updated_at TEXT NOT NULL,
  UNIQUE(owner_id, slug)
);

INSERT INTO datasets_new (
  id, slug, owner_id, title, summary, description, domain, license,
  visibility, moderation_status, featured, latest_version, download_count,
  created_at, updated_at
)
SELECT
  id, slug, owner_id, title, summary, description, domain, license,
  visibility, moderation_status, featured, latest_version, download_count,
  created_at, updated_at
FROM datasets;

DROP TABLE datasets;
ALTER TABLE datasets_new RENAME TO datasets;

CREATE INDEX IF NOT EXISTS idx_datasets_owner ON datasets(owner_id);
CREATE INDEX IF NOT EXISTS idx_datasets_slug ON datasets(slug);
CREATE INDEX IF NOT EXISTS idx_datasets_visibility_status ON datasets(visibility, moderation_status, created_at);
CREATE INDEX IF NOT EXISTS idx_datasets_domain ON datasets(domain);

CREATE TABLE benchmarks_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL,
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
  updated_at TEXT NOT NULL,
  UNIQUE(owner_id, slug)
);

INSERT INTO benchmarks_new (
  id, slug, owner_id, title, description, task_type, metric_name,
  metric_direction, dataset_id, dataset_version_id, ground_truth_key,
  scorer_config_json, status, starts_at, ends_at, created_at, updated_at
)
SELECT
  id, slug, owner_id, title, description, task_type, metric_name,
  metric_direction, dataset_id, dataset_version_id, ground_truth_key,
  scorer_config_json, status, starts_at, ends_at, created_at, updated_at
FROM benchmarks;

DROP TABLE benchmarks;
ALTER TABLE benchmarks_new RENAME TO benchmarks;

CREATE INDEX IF NOT EXISTS idx_benchmarks_owner ON benchmarks(owner_id);
CREATE INDEX IF NOT EXISTS idx_benchmarks_slug ON benchmarks(slug);
CREATE INDEX IF NOT EXISTS idx_benchmarks_status ON benchmarks(status, created_at);
CREATE INDEX IF NOT EXISTS idx_benchmarks_dataset ON benchmarks(dataset_id);

PRAGMA foreign_keys = ON;
