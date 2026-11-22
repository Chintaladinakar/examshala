import type { Metadata } from 'next';
import Link from 'next/link';
import { Brand } from '@/components/shell/brand';
import { ThemeToggle } from '@/components/shell/theme-toggle';
import { Panel } from '@/components/app/panel';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'Not available yet',
  robots: { index: false, follow: true },
};

/** Keeps a link's `?feature=` label short and plain before showing it back. */
function featureLabel(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return null;
  const cleaned = raw.replace(/[^\p{L}\p{N} &'-]/gu, ' ').replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned.slice(0, 40) : null;
}

/**
 * A few older links point here. Rather than promise anything, the page says
 * plainly that the page does not exist yet and sends people somewhere real.
 */
export default async function ComingSoonPage({
  searchParams,
}: {
  searchParams: Promise<{ feature?: string | string[] }>;
}) {
  const feature = featureLabel((await searchParams).feature);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-2 border-b px-4 py-3 sm:px-6">
        <Brand href="/" />
        <ThemeToggle />
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-10 sm:px-6">
        <div className="space-y-6">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-[-0.025em]">
              {feature ? `${feature} isn’t built yet` : 'This page isn’t built yet'}
            </h1>
            <p className="text-sm text-muted-foreground">
              There is nothing behind this link today. It is here so older links keep working, not because something is
              about to appear.
            </p>
          </div>

          <Panel title="What does work">
            <p className="text-sm text-muted-foreground">
              Exams, question banks, grading, results, attendance, timetables, materials and messaging all run inside a
              workspace. Sign in and you land on the dashboard for your role.
            </p>
          </Panel>

          <div className="flex flex-wrap gap-2">
            <Button asChild size="lg" className="h-10">
              <Link href="/">Back to home</Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="h-10">
              <Link href="/signin">Sign in</Link>
            </Button>
          </div>
        </div>
      </main>

      <footer className="px-4 py-6 sm:px-6">
        <p className="mx-auto max-w-xl text-xs text-muted-foreground">© {new Date().getFullYear()} EDUsphere</p>
      </footer>
    </div>
  );
}
