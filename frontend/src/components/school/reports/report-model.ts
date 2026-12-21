/**
 * Shapes GET /api/reports returns, and the small amount of arithmetic the
 * reports screen is allowed to do on them.
 *
 * The route proxies the backend's `GET /api/school/reports`
 * (`controllers/reports.controller.ts`), which answers in one of three shapes:
 *
 * - no `studentId`, teacher or principal: the directory summary;
 * - `studentId` of a student: that student's report card;
 * - `studentId` of a teacher or principal: that teacher's report.
 *
 * Every figure here is counted from rows the API sent. Nothing is estimated,
 * projected, or compared against an invented benchmark.
 */

export type ClassRef = { id: string; name: string };

export type ReportPerson = {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
};

/* -------------------------------------------------------------------------- */
/* Directory summary                                                           */
/* -------------------------------------------------------------------------- */

export type StudentDirectoryRow = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  class: ClassRef | null;
  /** Mean of this student's result percentages; null when nothing is marked. */
  avgScore: number | null;
  /** Share of attendance marks that count as attended; null when never marked. */
  attendanceRate: number | null;
};

export type TeacherDirectoryRow = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  classes: ClassRef[];
  attendanceRate: number | null;
};

export type DirectoryStats = {
  totalStudents: number;
  totalTutors: number;
  activeStudents: number;
  avgWorkspaceAttendance: number | null;
  avgTutorAttendance: number | null;
  avgWorkspaceScore: number | null;
};

export type ReportsDirectory = {
  isSummary: true;
  students: StudentDirectoryRow[];
  tutors: TeacherDirectoryRow[];
  stats: DirectoryStats;
};

/* -------------------------------------------------------------------------- */
/* Report cards                                                                */
/* -------------------------------------------------------------------------- */

export type AttendanceMark = {
  id: string;
  date: string;
  /** present | late | absent */
  status: string;
  Class: { name: string } | null;
};

export type ExamResultRecord = {
  id: string;
  subject: string;
  score: number;
  totalMarks: number;
  percentage: number;
  grade: string;
  rank: number | null;
  status: string;
  feedback: string | null;
  createdAt: string;
};

export type OnlineAttempt = {
  id: string;
  focusLoss: number;
  startedAt: string;
  submittedAt: string | null;
  status: string;
  Assignment: { Test: { title: string } | null } | null;
  Result: {
    score: number;
    maxScore: number;
    evaluatedAt: string | null;
    feedback: string | null;
  } | null;
};

export type StudentReportCard = {
  isSummary: false;
  isTutor: false;
  student: ReportPerson;
  classes: ClassRef[];
  attendance: AttendanceMark[];
  results: ExamResultRecord[];
  attempts: OnlineAttempt[];
};

export type TeacherReportCard = {
  isSummary: false;
  isTutor: true;
  tutor: ReportPerson;
  classes: ClassRef[];
  attendance: AttendanceMark[];
  /** Results of every student in the classes this teacher is linked to. */
  classResults: ExamResultRecord[];
};

export type ReportCardData = StudentReportCard | TeacherReportCard;
export type ReportsResponse = ReportsDirectory | ReportCardData;

export function isDirectory(data: ReportsResponse): data is ReportsDirectory {
  return (data as ReportsDirectory).isSummary === true;
}

/* -------------------------------------------------------------------------- */
/* Attendance                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * A late mark counts as attended. This is the convention the teacher and
 * principal screens use, and the one the backend uses for the rates in the
 * directory summary, so every figure a principal reads agrees with the others.
 */
export function countsAsAttended(status: string): boolean {
  const value = (status || '').toLowerCase();
  return value === 'present' || value === 'late';
}

export type AttendanceTally = {
  marks: number;
  attended: number;
  late: number;
  /** Marked absent. Approved leave and half days are counted separately. */
  absent: number;
  /** Leave, half day, or any other status the school records. */
  other: number;
  /** 0-100, or null when there is nothing to divide by. */
  rate: number | null;
};

export function tallyAttendance(records: AttendanceMark[]): AttendanceTally {
  let attended = 0;
  let late = 0;
  let absent = 0;
  let other = 0;
  for (const record of records) {
    const status = (record.status || '').toLowerCase();
    if (status === 'late') late += 1;
    // A day on approved leave is not a day the student stayed away, so it is
    // never counted as an absence; it still counts against the rate, exactly as
    // the backend counts it.
    if (countsAsAttended(status)) attended += 1;
    else if (status === 'absent') absent += 1;
    else other += 1;
  }
  return {
    marks: records.length,
    attended,
    late,
    absent,
    other,
    rate: records.length > 0 ? Math.round((attended / records.length) * 1000) / 10 : null,
  };
}

/* -------------------------------------------------------------------------- */
/* Results                                                                     */
/* -------------------------------------------------------------------------- */

export function meanPercentage(results: { percentage: number }[]): number | null {
  if (results.length === 0) return null;
  const total = results.reduce((sum, result) => sum + result.percentage, 0);
  return Math.round((total / results.length) * 10) / 10;
}

export const SCORE_BANDS: { label: string; min: number; max: number }[] = [
  { label: '0-39', min: 0, max: 40 },
  { label: '40-54', min: 40, max: 55 },
  { label: '55-69', min: 55, max: 70 },
  { label: '70-84', min: 70, max: 85 },
  { label: '85-100', min: 85, max: 101 },
];

/** Counts values into the bands above, for the distribution chart. */
export function bandCounts(values: number[]): { label: string; count: number }[] {
  return SCORE_BANDS.map((band) => ({
    label: band.label,
    count: values.filter((value) => value >= band.min && value < band.max).length,
  }));
}

export type SubjectSummary = {
  subject: string;
  results: number;
  average: number | null;
  highest: number;
  lowest: number;
};

/** One row per subject, for a teacher's classes or a student's transcript. */
export function summariseBySubject(results: ExamResultRecord[]): SubjectSummary[] {
  const groups = new Map<string, ExamResultRecord[]>();
  for (const result of results) {
    const key = result.subject || 'Unnamed subject';
    const list = groups.get(key);
    if (list) list.push(result);
    else groups.set(key, [result]);
  }
  return [...groups.entries()]
    .map(([subject, list]) => ({
      subject,
      results: list.length,
      average: meanPercentage(list),
      highest: Math.max(...list.map((result) => result.percentage)),
      lowest: Math.min(...list.map((result) => result.percentage)),
    }))
    .sort((a, b) => a.subject.localeCompare(b.subject));
}

/* -------------------------------------------------------------------------- */
/* Date range                                                                  */
/* -------------------------------------------------------------------------- */

export const PERIODS = [
  { value: 'all', label: 'All time', days: null },
  { value: '30', label: 'Last 30 days', days: 30 },
  { value: '90', label: 'Last 3 months', days: 90 },
  { value: '180', label: 'Last 6 months', days: 180 },
] as const;

export type PeriodValue = (typeof PERIODS)[number]['value'];

/**
 * Cut-off in milliseconds for a period, or null for "all time". Only ever
 * called from a memo that runs after data has loaded in the browser, never
 * during a server render, so the browser clock cannot shift the markup.
 */
export function periodCutoff(period: PeriodValue): number | null {
  const found = PERIODS.find((entry) => entry.value === period);
  if (!found || found.days === null) return null;
  return Date.now() - found.days * 86_400_000;
}

export function withinCutoff(value: string | null | undefined, cutoff: number | null): boolean {
  if (cutoff === null) return true;
  if (!value) return false;
  const time = new Date(value).getTime();
  return Number.isFinite(time) && time >= cutoff;
}

/* -------------------------------------------------------------------------- */
/* CSV export                                                                  */
/* -------------------------------------------------------------------------- */

type CsvValue = string | number | null | undefined;

function csvCell(value: CsvValue): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Slug for a file name: "Class 11 - B" becomes "class-11-b". */
export function fileSlug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'report'
  );
}

/**
 * Writes rows to a CSV file and hands it to the browser. The byte-order mark
 * and CRLF line endings are what spreadsheet apps need to read UTF-8, or names
 * with accents arrive mangled.
 */
export function downloadCsv(filename: string, rows: CsvValue[][]): void {
  const body = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([`﻿${body}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Today as YYYY-MM-DD, for file names. Call from an event handler. */
export function todayStamp(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}
