import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/school/authz';
import { getDashboardPathForRole } from '@/lib/auth';
import { AdminShell } from '@/components/admin/admin-shell';

export const dynamic = 'force-dynamic';

/**
 * Platform administration shell, and the server-side gate for every screen
 * under `/admin`.
 *
 * The gate is here rather than only at the edge: `getAllowedDashboardPaths`
 * (src/lib/auth.ts) lists `/admin` among the paths a principal may open, so the
 * proxy let a principal load all seven of these screens — the highest-privilege
 * surface in the product — where they saw the administrator chrome and a wall of
 * 403s, because every admin endpoint refuses them. Every other route group does
 * its own check in its layout; this one did not. Checked against the database
 * rather than the token's claim, so a demoted account loses access immediately.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireUser().catch(() => null);
  if (!viewer) redirect('/signin?error=unauthorized');
  if (viewer.role !== 'org_admin') redirect(getDashboardPathForRole(viewer.role));

  return (
    <AdminShell name={viewer.name} email={viewer.email} role={viewer.role}>
      {children}
    </AdminShell>
  );
}
