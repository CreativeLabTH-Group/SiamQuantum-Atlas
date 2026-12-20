export interface CardOwner {
  id?: string | null
  display_name?: string | null
  organization?: string | null
}

export interface CoverFields {
  cover_image_url?: string | null
  coverImage?: string | null
  thumbnail?: string | null
  thumbnail_url?: string | null
}

export interface DatasetCardItem extends CoverFields {
  id: number
  slug: string
  title: string
  summary?: string | null
  description?: string | null
  domain: string
  license: string
  visibility?: string | null
  featured?: boolean | null
  latest_version?: string | null
  download_count?: number | null
  created_at?: string | null
  updated_at?: string | null
  owner_id?: string | null
  owner?: CardOwner | null
  owner_name?: string | null
}

export interface ModelCardItem extends CoverFields {
  id: number
  slug: string
  title: string
  summary?: string | null
  framework: string
  task_type: string
  license?: string | null
  visibility?: string | null
  latest_version?: string | null
  download_count?: number | null
  owner_id?: string | null
  owner_name?: string | null
  owner?: CardOwner | null
  created_at?: string | null
  updated_at?: string | null
}

export interface NotebookCardItem extends CoverFields {
  id: number
  slug: string
  title: string
  summary?: string | null
  language: string
  execution_status?: string | null
  visibility?: string | null
  owner_id?: string | null
  owner_name?: string | null
  owner?: CardOwner | null
  created_at?: string | null
  updated_at?: string | null
}

export interface CourseCardItem extends CoverFields {
  id: number
  slug: string
  title: string
  summary?: string | null
  level?: string | null
  status?: string | null
  owner_id?: string | null
  owner_name?: string | null
  owner?: CardOwner | null
  lesson_count?: number | null
  duration?: string | number | null
  duration_minutes?: number | null
  progress_percent?: number | null
  completed_lessons?: number | null
  completed_lesson_count?: number | null
  progress?: { completed: number; total: number } | null
  created_at?: string | null
  updated_at?: string | null
}

export interface CompetitionCardItem extends CoverFields {
  id: number
  slug: string
  title: string
  description?: string | null
  rules_text?: string | null
  task_type?: string | null
  metric_name?: string | null
  metric_direction?: string | null
  status: string
  starts_at?: string | null
  ends_at?: string | null
  joined?: boolean | null
  participant_count?: number | null
  submission_count?: number | null
  owner?: CardOwner | null
  owner_id?: string | null
  owner_name?: string | null
}

export interface TeamCardItem extends CoverFields {
  id: number
  slug?: string | null
  name: string
  owner_id?: string | null
  role?: string | null
  joined_at?: string | null
  created_at?: string | null
  member_count?: number | null
  members?: unknown[] | null
  owner_name?: string | null
  owner?: CardOwner | null
  description?: string | null
}
