import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarCheck,
  ClipboardList,
  FolderOpen,
  type LucideIcon,
  Megaphone,
  MessageSquare,
  Clock,
} from 'lucide-react';
import { LiveExamPreview } from '@/components/marketing/live-preview';
import { LoopSection } from '@/components/marketing/loop-section';
import { SiteHeader } from '@/components/marketing/site-header';
import { Brand } from '@/components/shell/brand';
import { Button } from '@/components/ui/button';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';

export const metadata: Metadata = {
  title: 'EDUsphere — Online examinations for institutions',
  description:
    'One workspace for a school or institute: question banks, timed online exams that save as students answer, grading, results and analytics, plus attendance, timetables, materials and messaging.',
};

export default function HomePage() {
  return (
    <div className="min-h-dvh bg-background">
      <SiteHeader />
      <main>
        <Hero />
        <LoopSection />
        <Roles />
        <Operations />
        <Faq />
        <Close />
      </main>
      <SiteFooter />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Hero                                                                        */
/* -------------------------------------------------------------------------- */

function Hero() {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 md:pb-24 md:pt-20">
      <div className="max-w-3xl">
        <h1 className="text-4xl font-semibold leading-[1.05] tracking-[-0.04em] sm:text-5xl md:text-6xl">
          Run exam day without holding your breath.
        </h1>
        <p className="mt-6 max-w-[58ch] text-lg text-muted-foreground md:text-xl">
          EDUsphere is one workspace for your institution. Answers save as students write them, the clock is the same for
          everyone, and results land the moment grading ends.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Button asChild size="lg" className="h-10">
            <Link href="/signup">
              Get started
              <ArrowRight />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-10">
            <Link href="/signin">Sign in</Link>
          </Button>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">Free for institutions while credits last.</p>
      </div>

      <div className="relative mt-14 md:mt-20">
        <LiveExamPreview />
        <p className="mt-3 text-xs text-muted-foreground">
          The student&rsquo;s exam screen. Sample questions and names.
        </p>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Roles                                                                       */
/* -------------------------------------------------------------------------- */

const ROLES: { name: string; line: string; points: string[] }[] = [
  {
    name: 'Students',
    line: 'Know what is next and how it went.',
    points: [
      'Exams that open on time, on a phone or a laptop',
      'Answers saved continuously, safe through a reload',
      'Results with score, rank and the teacher’s feedback',
      'Timetable, attendance, announcements and messages',
    ],
  },
  {
    name: 'Teachers',
    line: 'Less admin between classes.',
    points: [
      'A question bank that is written once and reused',
      'Attendance for a class in under a minute',
      'Rubric grading with plagiarism flags',
      'Assignments, study materials and class messaging',
    ],
  },
  {
    name: 'Principals',
    line: 'The whole institution at a glance.',
    points: [
      'Approve teachers, students and admission requests',
      'Departments, subjects, classes and the timetable',
      'Exams and questions awaiting approval',
      'Institution-wide results, attendance and activity',
    ],
  },
];

function Roles() {
  return (
    <section id="roles" className="scroll-mt-20 border-t">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 md:py-28">
        <h2 className="max-w-2xl text-3xl font-semibold tracking-[-0.03em] md:text-4xl">
          One workspace, three points of view.
        </h2>
        <div className="mt-12 grid gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-3">
          {ROLES.map((r) => (
            <div key={r.name} className="bg-card p-6 md:p-8">
              <h3 className="text-lg font-medium tracking-[-0.02em]">{r.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{r.line}</p>
              <ul className="mt-6 space-y-3 text-sm">
                {r.points.map((p) => (
                  <li key={p} className="flex gap-3 border-t pt-3 first:border-t-0 first:pt-0">
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Operations                                                                  */
/* -------------------------------------------------------------------------- */

const OPERATIONS: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: CalendarCheck, title: 'Attendance', body: 'Mark a class in one pass, copy a previous day, and watch rates per student and class.' },
  { icon: Clock, title: 'Timetable', body: 'Periods by class and teacher, with the current period marked for whoever is looking.' },
  { icon: ClipboardList, title: 'Assignments', body: 'Set work with a due date and a rubric, then grade submissions against it.' },
  { icon: FolderOpen, title: 'Study materials', body: 'Share notes and papers with a class; downloads stay inside the workspace.' },
  { icon: Megaphone, title: 'Announcements', body: 'Post to the institution and reach students where they already look.' },
  { icon: MessageSquare, title: 'Messaging', body: 'Direct conversations between teachers, students and the office.' },
];

function Operations() {
  return (
    <section id="operations" className="scroll-mt-20 border-t">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 md:py-28">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-[-0.03em] md:text-4xl">The rest of the school year, too.</h2>
          <p className="mt-4 text-base text-muted-foreground md:text-lg">
            Exams are the hard part. Everything around them lives in the same workspace, so nobody keeps a second
            spreadsheet.
          </p>
        </div>
        <dl className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {OPERATIONS.map((o) => (
            <div key={o.title} className="border-t pt-5">
              <dt className="flex items-center gap-2.5 text-base font-medium">
                <o.icon className="size-4 text-muted-foreground" />
                {o.title}
              </dt>
              <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">{o.body}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* FAQ                                                                         */
/* -------------------------------------------------------------------------- */

const FAQS = [
  {
    q: 'What happens if a student loses connection during an exam?',
    a: 'Answers are saved as the student works, and the attempt keeps the time it had. When the connection returns, or the page is reloaded, the student continues from the same question with the same clock. If the window closes while they are away, the attempt is submitted with everything saved up to that point.',
  },
  {
    q: 'Can students take exams on a phone?',
    a: 'Yes. The attempt screen is built for a phone first: large options, a question palette that opens as a sheet, and a clock that stays visible. Teacher and principal screens assume a laptop but work on a tablet.',
  },
  {
    q: 'Which question types are supported?',
    a: 'Multiple choice, true or false, numerical, short answer, long answer, coding, case study, matching and ordering. Multiple choice, true or false and numerical questions grade themselves on submission; the rest go to a teacher, who can score them against a rubric.',
  },
  {
    q: 'How does EDUsphere keep an exam fair?',
    a: 'The clock runs on the server, so it is the same for everyone. Questions and options can be shuffled per student. Leaving the exam window is recorded on the attempt for the teacher to see. There is no webcam proctoring and no lockdown browser.',
  },
  {
    q: 'Can one institution have several workspaces?',
    a: 'Each institution is one workspace. A person can belong to more than one and switch between them from the sidebar, which is how a teacher at two institutions, or a principal who also teaches, works day to day.',
  },
  {
    q: 'What does it cost?',
    a: 'It is free for institutions while credits last. There are no tiers to compare and no card to enter.',
  },
];

function Faq() {
  return (
    <section id="faq" className="scroll-mt-20 border-t">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 md:py-28">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16">
          <h2 className="text-3xl font-semibold tracking-[-0.03em] md:text-4xl">Questions people ask first.</h2>
          <Accordion type="single" collapsible className="w-full">
            {FAQS.map((f) => (
              <AccordionItem key={f.q} value={f.q}>
                <AccordionTrigger className="text-left text-base">{f.q}</AccordionTrigger>
                <AccordionContent className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
                  {f.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Close                                                                       */
/* -------------------------------------------------------------------------- */

function Close() {
  return (
    <section className="border-t">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 md:py-28">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-[-0.03em] md:text-4xl">Start with one class.</h2>
          <p className="mt-4 text-base text-muted-foreground md:text-lg">
            Create an account, request a workspace for your institution, and run your first exam this week. Teachers and
            students join with an email.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="h-10">
              <Link href="/signup">
                Create an account
                <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-10">
              <Link href="/signin">Sign in</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Footer                                                                      */
/* -------------------------------------------------------------------------- */

function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Brand href="/" />
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <a href="#loop" className="outline-none hover:text-foreground focus-visible:text-foreground">
            How it works
          </a>
          <a href="#faq" className="outline-none hover:text-foreground focus-visible:text-foreground">
            Questions
          </a>
          <Link href="/signin" className="outline-none hover:text-foreground focus-visible:text-foreground">
            Sign in
          </Link>
          <a
            href="mailto:chintaladinakar7@gmail.com"
            className="outline-none hover:text-foreground focus-visible:text-foreground"
          >
            Contact
          </a>
        </nav>
        <p className="text-sm text-muted-foreground">© {new Date().getFullYear()} EDUsphere</p>
      </div>
    </footer>
  );
}
