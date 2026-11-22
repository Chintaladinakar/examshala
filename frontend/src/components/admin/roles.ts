import { roleLabel } from '@/lib/client-auth';

/**
 * Platform roles as the database stores them (lowercase). `tutor` is the legacy
 * spelling of `teacher`; both mean the same role, so the UI shows one option and
 * normalises on the way in.
 */
export type PlatformRole = 'org_admin' | 'principal' | 'teacher' | 'student' | 'parent';

export const ROLE_OPTIONS: { value: PlatformRole; label: string }[] = [
  { value: 'org_admin', label: 'Platform admin' },
  { value: 'principal', label: 'Principal' },
  { value: 'teacher', label: 'Teacher' },
  { value: 'student', label: 'Student' },
  { value: 'parent', label: 'Parent' },
];

/** Roles the backend accepts on POST /api/admin/invites. */
export const INVITE_ROLE_OPTIONS = ROLE_OPTIONS.filter((r) => r.value !== 'parent');

export function normalizeRole(role: string | null | undefined): PlatformRole {
  const r = (role ?? '').toLowerCase();
  if (r === 'tutor') return 'teacher';
  if (r === 'org_admin' || r === 'principal' || r === 'teacher' || r === 'student' || r === 'parent') {
    return r;
  }
  return 'student';
}

/** "Platform admin", "Teacher", … for any casing or the legacy `tutor`. */
export function roleName(role: string | null | undefined): string {
  return roleLabel((role ?? '').toLowerCase());
}

/** Database user statuses. */
export const USER_STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
  { value: 'INVITED', label: 'Invited' },
];

export function normalizeStatus(status: string | null | undefined, isActive?: boolean): string {
  const s = (status ?? '').toUpperCase();
  if (s === 'ACTIVE' || s === 'INACTIVE' || s === 'INVITED') return s;
  return isActive ? 'ACTIVE' : 'INACTIVE';
}
