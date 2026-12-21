import Link from 'next/link';
import { Brand } from '@/components/shell/brand';
import { ExamAttemptPreview } from '@/components/shell/product-preview';
import { ThemeToggle } from '@/components/shell/theme-toggle';

/**
 * Sign-in, sign-up and password recovery. Form on the left; on large screens
 * the right half shows the exam screen students will use.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex min-h-dvh flex-col px-6 py-6 sm:px-10">
        <header className="flex items-center justify-between">
          <Brand href="/" />
          <ThemeToggle />
        </header>
        <main className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-[380px]">{children}</div>
        </main>
        <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} EDUsphere</span>
          <Link href="/" className="outline-none hover:text-foreground focus-visible:text-foreground">
            Back to home
          </Link>
        </footer>
      </div>

      <aside className="relative hidden overflow-hidden border-l bg-muted/40 lg:flex lg:flex-col lg:justify-center">
        <div className="relative mx-auto w-full max-w-[560px] space-y-8 px-10">
          <div className="space-y-2">
            <p className="text-2xl font-semibold tracking-[-0.03em]">Exam day, without the chaos.</p>
            <p className="max-w-[46ch] text-sm text-muted-foreground">
              Answers save as students go. The clock is the same for everyone. Results land the moment grading ends.
            </p>
          </div>
          <ExamAttemptPreview />
        </div>
      </aside>
    </div>
  );
}
