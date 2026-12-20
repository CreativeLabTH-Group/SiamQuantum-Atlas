export interface StarterDatasetArtifact {
  slug: string;
  title: string;
  summary: string;
  description: string;
  domain: string;
  license: string;
  featured?: boolean;
  versionTag: string;
  changelog: string;
  fileName: string;
  contentType: string;
  content: string;
}

export interface StarterModelArtifact {
  slug: string;
  title: string;
  summary: string;
  framework: string;
  taskType: string;
  license: string;
  versionTag: string;
  changelog: string;
  fileName: string;
  contentType: string;
  content: string;
}

export interface StarterNotebook {
  slug: string;
  title: string;
  summary: string;
  language: "python" | "qasm" | "typescript";
  codeContent: string;
  datasetSlug?: string | null;
  benchmarkSlug?: string | null;
  linkedModelSlugs?: string[];
}

export interface StarterQuizQuestion {
  sortOrder: number;
  promptMd: string;
  kind: "single" | "multi";
  options: string[];
  correctIndices: number[];
  explanationMd: string;
}

export interface StarterLesson {
  slug: string;
  title: string;
  contentMd: string;
  sortOrder: number;
  durationMinutes: number;
  datasetSlug?: string | null;
  benchmarkSlug?: string | null;
  notebookSlug?: string | null;
  quizQuestions: StarterQuizQuestion[];
}

export interface StarterCourse {
  slug: string;
  title: string;
  summary: string;
  level: "beginner" | "intermediate" | "advanced";
  estimatedHours: number;
  learningOutcomes: string[];
  prerequisites: string[];
  lessons: StarterLesson[];
}

export interface StarterDiscussionReply {
  body: string;
}

export interface StarterDiscussion {
  targetType: "dataset" | "benchmark" | "model" | "notebook" | "course" | "team";
  targetSlug: string;
  title: string;
  body: string;
  replies?: StarterDiscussionReply[];
}

export interface StarterDescriptionSection {
  id?: string;
  title: string;
  body: string;
}

export interface StarterLink {
  label: string;
  url: string;
}

export interface StarterBenchmarkTask {
  slug: string;
  title: string;
  description: string;
  taskType: "classification" | "regression" | "qasm" | "other" | "suite";
  metricName: string;
  metricDirection: "asc" | "desc";
  datasetSlug?: string | null;
}

export interface StarterBenchmarkModelScore {
  taskSlug: string;
  modelSlug: string;
  score: number;
  notes: string;
}

export interface StarterBenchmark {
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  descriptionSections: StarterDescriptionSection[];
  citationText: string;
  provenanceSources: StarterLink[];
  provenanceCitations: StarterLink[];
  tasks: StarterBenchmarkTask[];
  modelScores: StarterBenchmarkModelScore[];
}
