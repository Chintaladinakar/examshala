/**
 * Shapes and helpers shared by the question bank and the exam question picker.
 *
 * The contract comes from `backend/prisma/schema.prisma` (model Question) and
 * `backend/src/controllers/questions.controller.ts`: nine question types, four
 * difficulties, free-text subject, `options` and `correctAnswer` stored as JSON.
 */

export type Question = {
  id: string;
  type: string;
  difficulty: string;
  subject: string;
  chapter?: string | null;
  topic?: string | null;
  tags: string[];
  questionText: string;
  options?: unknown;
  correctAnswer?: unknown;
  explanation?: string | null;
  reviewStatus: string;
  reviewNote?: string | null;
  isArchived?: boolean;
  createdAt?: string;
  CreatedBy?: { id: string; name: string } | null;
};

export type QuestionType = {
  value: string;
  label: string;
  /** The type is written as a list of choices. */
  options: boolean;
  /** The exam engine can mark this type without a teacher. */
  autoScored: boolean;
  /** Offered in the editor. `match` and `ordering` are stored by the API but no
   *  attempt screen can render them, so they are read-only here. */
  authorable: boolean;
};

export const QUESTION_TYPES: QuestionType[] = [
  { value: 'mcq', label: 'Multiple choice', options: true, autoScored: true, authorable: true },
  { value: 'true_false', label: 'True or false', options: true, autoScored: true, authorable: true },
  { value: 'numerical', label: 'Numerical', options: false, autoScored: true, authorable: true },
  { value: 'short_answer', label: 'Short answer', options: false, autoScored: false, authorable: true },
  { value: 'long_answer', label: 'Long answer', options: false, autoScored: false, authorable: true },
  { value: 'case_study', label: 'Case study', options: false, autoScored: false, authorable: true },
  { value: 'coding', label: 'Coding', options: false, autoScored: false, authorable: true },
  { value: 'match', label: 'Match the following', options: true, autoScored: false, authorable: false },
  { value: 'ordering', label: 'Ordering', options: true, autoScored: false, authorable: false },
];

export const DIFFICULTIES = ['easy', 'medium', 'hard', 'expert'] as const;

export const REVIEW_STATUSES = ['pending', 'approved', 'rejected'] as const;

export function questionTypeMeta(value: string): QuestionType | undefined {
  return QUESTION_TYPES.find((t) => t.value === value);
}

export function questionTypeLabel(value: string): string {
  return questionTypeMeta(value)?.label ?? prettify(value);
}

export function difficultyLabel(value: string): string {
  return prettify(value);
}

function prettify(value: string): string {
  const s = (value ?? '').replace(/[_-]+/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** `options` is JSON; only arrays of printable values are usable as choices. */
export function optionList(options: unknown): string[] {
  if (!Array.isArray(options)) return [];
  return options.filter((o) => typeof o === 'string' || typeof o === 'number').map((o) => String(o));
}

/** Readable form of the stored `correctAnswer`, whatever JSON shape it holds. */
export function answerText(correctAnswer: unknown): string | null {
  if (correctAnswer === null || correctAnswer === undefined || correctAnswer === '') return null;
  if (typeof correctAnswer === 'string') return correctAnswer;
  if (typeof correctAnswer === 'number' || typeof correctAnswer === 'boolean') return String(correctAnswer);
  if (Array.isArray(correctAnswer)) return correctAnswer.map((v) => String(v)).join(', ');
  return JSON.stringify(correctAnswer);
}

export type QuestionFilters = {
  search?: string;
  subject?: string;
  type?: string;
  difficulty?: string;
  reviewStatus?: string;
};

/**
 * Builds the `/api/questions` query. The backend matches `subject` exactly
 * (case-insensitive) and `search` as a substring of the question text.
 */
export function questionsPath(filters: QuestionFilters, page = 1, limit = 50): string {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(limit));
  if (filters.search?.trim()) params.set('search', filters.search.trim());
  if (filters.subject) params.set('subject', filters.subject);
  if (filters.type) params.set('type', filters.type);
  if (filters.difficulty) params.set('difficulty', filters.difficulty);
  if (filters.reviewStatus) params.set('reviewStatus', filters.reviewStatus);
  return `/api/questions?${params.toString()}`;
}
