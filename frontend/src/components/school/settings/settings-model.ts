/**
 * Shapes GET /api/principal/settings returns (backend
 * `school.controller.ts: getPrincipalSettings`), plus the payloads the same
 * route accepts back.
 *
 * The route is also used by the workspace setup screen, which POSTs
 * `{ entityType, name }` to create the first classes and subjects. That
 * contract is fixed; only the PATCH payload grew to carry the whole workspace
 * profile the backend has always accepted.
 */

export type WorkspaceProfile = {
  id: string;
  name: string;
  institutionType: string | null;
  address: string | null;
  contactNumber: string | null;
  contactEmail: string | null;
  academicYear?: string | null;
  term?: string | null;
  semester?: string | null;
};

export type AcademicSettings = {
  academicYear: string | null;
  term: string | null;
  semester: string | null;
};

export type SettingsClassRow = {
  id: string;
  name: string;
  studentCount: number;
  teacherCount: number;
  department: { id: string; name: string } | null;
  status: string;
};

export type SettingsSubjectRow = {
  id: string;
  name: string;
  status: string;
};

export type AuditLogRow = {
  id: string;
  action: string;
  user: string;
  email: string;
  date: string;
  module: string;
};

export type PrincipalSettings = {
  workspace: WorkspaceProfile;
  academicSettings: AcademicSettings;
  classes: SettingsClassRow[];
  subjects: SettingsSubjectRow[];
  auditLogs: AuditLogRow[];
};

/** The set offered when a workspace is requested, so the two screens agree. */
export const INSTITUTION_TYPES = [
  'School',
  'College',
  'Tuition Center',
  'Coaching Institute',
  'Training Center',
] as const;

/** Modules `getPrincipalSettings` tags log rows with. */
export const AUDIT_MODULES = [
  'Teachers',
  'Students',
  'Attendance',
  'Assignments',
  'Announcements',
  'Evaluations',
  'General',
] as const;

/** Trims a form value to what the API should store: a string, or null. */
export function trimmedOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}
