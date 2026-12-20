ALTER TABLE course_lessons ADD COLUMN video_provider TEXT;
ALTER TABLE course_lessons ADD COLUMN video_id TEXT;
ALTER TABLE course_lessons ADD COLUMN duration_minutes INTEGER;

ALTER TABLE courses ADD COLUMN learning_outcomes TEXT;
ALTER TABLE courses ADD COLUMN prerequisites TEXT;
ALTER TABLE courses ADD COLUMN estimated_hours REAL;
