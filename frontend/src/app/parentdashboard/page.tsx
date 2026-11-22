import type { Metadata } from 'next';
import Link from 'next/link';
import { Panel } from '@/components/app/panel';
import { Brand } from '@/components/shell/brand';
import { ThemeToggle } from '@/components/shell/theme-toggle';
import { Button } from '@/components/ui/button';
import { SignOutButton } from './sign-out-button';

export const metadata: Metadata = {
  title: 'Parent account',
  robots: { index: false, follow: true },
};

/**
 * A parent signing in used to land on a 404.
 *
 * The role is wired up everywhere except the screen: `getDashboardPathForRole('parent')`
 * sends them here, accounts exist with approved `ParentStudentLink` rows, a student can
 * request or remove a link (`/api/student/parents/*`) and an administrator can approve or
 * reject one (`/api/admin/parent-links/*`) — but no parent-facing page was ever built, so
 * the destination simply did not exist.
 *
 * This page is not the parent portal. It exists so a valid account is told plainly what
 * is going on and can sign out, instead of being dropped on "This page could not be
 * found". It deliberately promises nothing and shows no child's data: the endpoints a
 * parent would need (`/api/student/*`) refuse this role with 403 today, and inventing a
 * view on top of that would mean inventing the figures in it.
 */
export default function ParentDashboardPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-2 border-b px-4 py-3 sm:px-6">
        <Brand href="/" />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <SignOutButton />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-10 sm:px-6">
        <div className="space-y-6">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-[-0.025em]">There is no parent view yet</h1>
            <p className="text-sm text-muted-foreground">
              Your account is real and your sign-in worked. What does not exist yet is a screen for it — attendance,
              results and messages are only built for students, teachers and principals so far.
            </p>
          </div>

          <Panel title="What this means today">
            <p className="text-sm text-muted-foreground">
              A student can already link a parent to their account, and the school can approve it, so the link you may
              have been told about is probably in place. Nothing reads it back to you yet. Until that is built, ask the
              school directly for your child&rsquo;s attendance or results — they can see all of it.
            </p>
          </Panel>

          <div className="flex flex-wrap gap-2">
            <Button asChild size="lg" className="h-10">
              <Link href="/">Back to home</Link>
            </Button>
            <SignOutButton variant="outline" />
          </div>
        </div>
      </main>

      <footer className="px-4 py-6 sm:px-6">
        <p className="mx-auto max-w-xl text-xs text-muted-foreground">© {new Date().getFullYear()} EDUsphere</p>
      </footer>
    </div>
  );
}
