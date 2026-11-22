/**
 * Decodes a JWT payload without verifying the signature.
 * Suitable for edge runtimes like Next.js middleware where crypto modules are restricted.
 */
export function decodeJwtPayload(token: string) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new Error('Invalid token format');
    }
    const payloadBase64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payloadJson = atob(payloadBase64);
    return JSON.parse(decodeURIComponent(escape(payloadJson)));
  } catch (error) {
    return null;
  }
}

/**
 * Normalizes roles to string dashboard paths.
 */
export function getDashboardPathForRole(role: string): string {
  if (!role) return '/';
  switch (role.toLowerCase()) {
    case 'student':
      return '/studentdashboard';
    case 'tutor':
      return '/tutordashboard';
    case 'principal':
      return '/principledashboard';
    case 'teacher':
      return '/tutordashboard';
    case 'parent':
      return '/parentdashboard';
    case 'org_admin':
      return '/admin';
    default:
      return '/';
  }
}

/**
 * Returns all dashboard paths a given role is allowed to access.
 * Principals can access both /principledashboard (principal mode) and
 * /tutordashboard (teacher mode) for mode switching.
 * This also grants access to shared sub-routes like /students, /classes, etc.
 */
export function getAllowedDashboardPaths(role: string): string[] {
  if (!role) return ['/'];

  // Shared school routes accessible to principals and teachers
  const sharedSchoolRoutes = [
    '/students',
    '/classes',
    '/attendance',
    '/logs',
    '/tests',
    '/profile',
    '/coming-soon',
  ];

  switch (role.toLowerCase()) {
    case 'student':
      return ['/studentdashboard'];
    case 'tutor':
      return ['/tutordashboard'];
    case 'principal':
      // Both dashboards, because a principal switches into teaching mode, plus the
      // shared school routes. NOT `/admin`: that is the platform admin area, which spans
      // every workspace, and a principal runs one school. This list used to include it,
      // which is why a principal could open all seven admin pages — the admin route group
      // was the only one without its own server-side check to catch it.
      return ['/principledashboard', '/tutordashboard', ...sharedSchoolRoutes];
    case 'teacher':
      return ['/tutordashboard', ...sharedSchoolRoutes];
    case 'parent':
      return ['/parentdashboard'];
    case 'org_admin':
      return ['/admin'];
    default:
      return ['/'];
  }
}
