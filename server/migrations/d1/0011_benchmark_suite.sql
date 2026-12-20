ALTER TABLE benchmarks ADD COLUMN subtitle TEXT DEFAULT '';
ALTER TABLE benchmarks ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public';
ALTER TABLE benchmarks ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE benchmarks ADD COLUMN description_sections_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE benchmarks ADD COLUMN citation_text TEXT DEFAULT '';
ALTER TABLE benchmarks ADD COLUMN provenance_sources_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE benchmarks ADD COLUMN provenance_citations_json TEXT NOT NULL DEFAULT '[]';

CREATE TABLE IF NOT EXISTS benchmark_collaborators (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  benchmark_id INTEGER NOT NULL REFERENCES benchmarks(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'editor',
  created_at TEXT NOT NULL,
  UNIQUE(benchmark_id, user_id)
);

CREATE TABLE IF NOT EXISTS benchmark_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL,
  owner_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  task_type TEXT NOT NULL DEFAULT 'classification',
  metric_name TEXT NOT NULL DEFAULT 'accuracy',
  metric_direction TEXT NOT NULL DEFAULT 'desc',
  dataset_id INTEGER REFERENCES datasets(id) ON DELETE SET NULL,
  visibility TEXT NOT NULL DEFAULT 'private',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(owner_id, slug)
);

CREATE TABLE IF NOT EXISTS benchmark_task_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  benchmark_id INTEGER NOT NULL REFERENCES benchmarks(id) ON DELETE CASCADE,
  task_id INTEGER NOT NULL REFERENCES benchmark_tasks(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE(benchmark_id, task_id)
);

CREATE TABLE IF NOT EXISTS benchmark_model_scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  benchmark_id INTEGER NOT NULL REFERENCES benchmarks(id) ON DELETE CASCADE,
  task_id INTEGER NOT NULL REFERENCES benchmark_tasks(id) ON DELETE CASCADE,
  model_id INTEGER NOT NULL REFERENCES models(id) ON DELETE CASCADE,
  score REAL NOT NULL,
  submitted_by TEXT REFERENCES local_users(id) ON DELETE SET NULL,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  UNIQUE(benchmark_id, task_id, model_id)
);

CREATE INDEX IF NOT EXISTS idx_benchmark_collaborators_user ON benchmark_collaborators(user_id);
CREATE INDEX IF NOT EXISTS idx_benchmark_tasks_owner ON benchmark_tasks(owner_id);
CREATE INDEX IF NOT EXISTS idx_benchmark_tasks_visibility ON benchmark_tasks(visibility);
CREATE INDEX IF NOT EXISTS idx_benchmark_task_links_benchmark ON benchmark_task_links(benchmark_id);
CREATE INDEX IF NOT EXISTS idx_benchmark_model_scores_benchmark ON benchmark_model_scores(benchmark_id);
