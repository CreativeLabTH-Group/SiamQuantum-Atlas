CREATE TABLE IF NOT EXISTS lesson_quiz_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lesson_id INTEGER NOT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 1,
  prompt_md TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'single' CHECK (kind IN ('single', 'multi')),
  options_json TEXT NOT NULL,
  correct_json TEXT NOT NULL,
  explanation_md TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_lesson_quiz_questions_lesson_sort
  ON lesson_quiz_questions (lesson_id, sort_order, id);

CREATE TABLE IF NOT EXISTS lesson_quiz_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
  answers_json TEXT NOT NULL,
  score INTEGER NOT NULL,
  total INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_lesson_quiz_attempts_user_lesson
  ON lesson_quiz_attempts (user_id, lesson_id, created_at);
