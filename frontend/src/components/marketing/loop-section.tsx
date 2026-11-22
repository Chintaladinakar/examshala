'use client';

import * as React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check } from 'lucide-react';
import { Meter } from '@/components/app/meter';
import { StatusBadge } from '@/components/app/status-badge';
import { cn } from '@/lib/utils';

/*
 * Every name, score and question below is synthetic sample data that
 * illustrates the product. Nothing here is a customer or a real result.
 */

type Stage = {
  id: string;
  title: string;
  body: string;
  render: () => React.ReactNode;
};

const STAGES: Stage[] = [
  {
    id: 'bank',
    title: 'Question bank',
    body: 'Teachers write questions once and reuse them: multiple choice, true or false, numerical, short and long answer. Principals approve what goes into the bank.',
    render: () => <BankFragment />,
  },
  {
    id: 'exam',
    title: 'Exam',
    body: 'Pick questions, set marks and negative marking, choose the class and the window. Shuffle questions and options per student if you want.',
    render: () => <ExamFragment />,
  },
  {
    id: 'attempt',
    title: 'Attempt',
    body: 'Students answer on a phone or a laptop. Every answer saves as they go, and a reload picks up where they left off with the time they had.',
    render: () => <AttemptFragment />,
  },
  {
    id: 'grading',
    title: 'Grading',
    body: 'Objective answers grade themselves the moment a student submits. Written work is scored against a rubric, with plagiarism flags where needed.',
    render: () => <GradingFragment />,
  },
  {
    id: 'results',
    title: 'Results',
    body: 'Students see their score, rank and feedback. Teachers and principals see distributions by class, subject and exam.',
    render: () => <ResultsFragment />,
  },
];

export function LoopSection() {
  const [active, setActive] = React.useState(0);
  const reduce = useReducedMotion();
  const stage = STAGES[active]!;

  return (
    <section id="loop" className="scroll-mt-20 border-t">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 md:py-28">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-[-0.03em] md:text-4xl">The whole assessment loop, in one place.</h2>
          <p className="mt-4 text-base text-muted-foreground md:text-lg">
            From the first question a teacher writes to the result a student reads, nothing leaves the workspace.
          </p>
        </div>

        <div className="mt-12 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
          <div role="tablist" aria-label="Assessment stages" aria-orientation="vertical" className="flex flex-col">
            {STAGES.map((s, i) => {
              const selected = i === active;
              return (
                <button
                  key={s.id}
                  role="tab"
                  id={`stage-tab-${s.id}`}
                  aria-selected={selected}
                  aria-controls="stage-panel"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActive(i)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
                      e.preventDefault();
                      const next = (i + 1) % STAGES.length;
                      setActive(next);
                      document.getElementById(`stage-tab-${STAGES[next]!.id}`)?.focus();
                    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                      e.preventDefault();
                      const prev = (i - 1 + STAGES.length) % STAGES.length;
                      setActive(prev);
                      document.getElementById(`stage-tab-${STAGES[prev]!.id}`)?.focus();
                    }
                  }}
                  className={cn(
                    'group relative border-t py-5 text-left outline-none first:border-t-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background',
                    'lg:first:border-t'
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute left-0 top-[-1px] h-px bg-foreground transition-[width] duration-500 ease-[var(--ease-out-expo)]',
                      selected ? 'w-full' : 'w-0'
                    )}
                  />
                  <span className="flex items-baseline gap-4">
                    <span className={cn('text-xs tabular transition-colors', selected ? 'text-foreground' : 'text-muted-foreground')}>
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span>
                      <span
                        className={cn(
                          'block text-lg font-medium tracking-[-0.02em] transition-colors',
                          selected ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground'
                        )}
                      >
                        {s.title}
                      </span>
                      <span
                        className={cn(
                          'grid transition-[grid-template-rows,opacity] duration-300 ease-[var(--ease-out-expo)]',
                          selected ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                        )}
                      >
                        <span className="overflow-hidden">
                          <span className="block pt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</span>
                        </span>
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div
            id="stage-panel"
            role="tabpanel"
            aria-labelledby={`stage-tab-${stage.id}`}
            className="relative min-h-[360px] overflow-hidden rounded-xl border bg-muted/30 p-4 sm:p-6"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={stage.id}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="h-full"
              >
                {stage.render()}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Fragments                                                                   */
/* -------------------------------------------------------------------------- */

function Frame({ title, meta, children }: { title: string; meta?: string; children: React.ReactNode }) {
  return (
    <div aria-hidden="true" className="pointer-events-none select-none overflow-hidden rounded-lg border bg-card shadow-lg">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <span className="text-sm font-medium">{title}</span>
        {meta && <span className="text-xs text-muted-foreground">{meta}</span>}
      </div>
      {children}
    </div>
  );
}

function BankFragment() {
  const rows = [
    { q: 'Define the SI unit of electric current.', s: 'Physics', d: 'Easy', st: 'approved' },
    { q: 'Solve for x: 3x² − 12 = 0', s: 'Mathematics', d: 'Medium', st: 'approved' },
    { q: 'Explain the role of catalysts in equilibrium.', s: 'Chemistry', d: 'Hard', st: 'pending' },
    { q: 'True or false: sound travels faster in water than in air.', s: 'Physics', d: 'Easy', st: 'approved' },
    { q: 'Write a short note on federalism in India.', s: 'Civics', d: 'Medium', st: 'draft' },
  ];
  return (
    <Frame title="Question bank" meta="248 questions">
      <ul className="divide-y text-sm">
        {rows.map((r) => (
          <li key={r.q} className="flex items-center gap-3 px-4 py-3">
            <span className="min-w-0 flex-1 truncate">{r.q}</span>
            <span className="hidden w-24 text-xs text-muted-foreground sm:block">{r.s}</span>
            <span className="hidden w-14 text-xs text-muted-foreground md:block">{r.d}</span>
            <StatusBadge status={r.st} />
          </li>
        ))}
      </ul>
    </Frame>
  );
}

function ExamFragment() {
  const items = [
    ['Class', '11 · Section B'],
    ['Opens', 'Thu, 13 Nov · 9:00'],
    ['Duration', '45 minutes'],
    ['Questions', '20 · 40 marks'],
    ['Negative marking', '0.5 per wrong answer'],
    ['Shuffle', 'Questions and options'],
  ];
  return (
    <Frame title="Physics · Unit test 3" meta="Scheduled">
      <dl className="divide-y text-sm">
        {items.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[9rem_1fr] gap-4 px-4 py-3">
            <dt className="text-muted-foreground">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </Frame>
  );
}

function AttemptFragment() {
  return (
    <Frame title="Question 13 of 20" meta="42:18">
      <div className="h-px bg-border">
        <div className="h-full w-[58%] bg-foreground" />
      </div>
      <div className="space-y-3 p-4">
        <p className="text-sm leading-relaxed">How long does a ball thrown upward at 19.6 m/s take to reach its highest point?</p>
        {['1 s', '2 s', '3 s'].map((o, i) => (
          <div
            key={o}
            className={cn('flex items-center gap-3 rounded-lg border px-3 py-2 text-sm', i === 1 && 'border-foreground/60 bg-accent')}
          >
            <span
              className={cn(
                'flex size-5 items-center justify-center rounded-full border text-[11px]',
                i === 1 ? 'border-foreground bg-foreground text-background' : 'text-muted-foreground'
              )}
            >
              {String.fromCharCode(65 + i)}
            </span>
            {o}
          </div>
        ))}
        <p className="flex items-center gap-1.5 pt-1 text-xs text-muted-foreground">
          <Check className="size-3.5" /> Saved just now
        </p>
      </div>
    </Frame>
  );
}

function GradingFragment() {
  const criteria = [
    { c: 'Understanding of the concept', s: 4, m: 5 },
    { c: 'Use of examples', s: 3, m: 3 },
    { c: 'Structure and clarity', s: 2, m: 4 },
    { c: 'Originality', s: 3, m: 3 },
  ];
  return (
    <Frame title="Essay · Federalism in India" meta="Meera Pillai">
      <ul className="divide-y text-sm">
        {criteria.map((r) => (
          <li key={r.c} className="space-y-2 px-4 py-3">
            <div className="flex items-center justify-between gap-4">
              <span>{r.c}</span>
              <span className="tabular text-muted-foreground">
                {r.s} / {r.m}
              </span>
            </div>
            <Meter value={r.s} max={r.m} size="xs" />
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between border-t px-4 py-3 text-sm">
        <span className="font-medium">Total</span>
        <span className="tabular font-medium">12 / 15</span>
      </div>
    </Frame>
  );
}

function ResultsFragment() {
  const bands = [
    { label: '0–40%', n: 2 },
    { label: '40–60%', n: 5 },
    { label: '60–75%', n: 9 },
    { label: '75–90%', n: 11 },
    { label: '90–100%', n: 4 },
  ];
  const max = Math.max(...bands.map((b) => b.n));
  return (
    <Frame title="Physics · Unit test 3" meta="31 of 32 submitted">
      <div className="grid grid-cols-3 divide-x border-b text-center">
        {[
          ['Average', '71.4%'],
          ['Highest', '97.5%'],
          ['Pass rate', '94%'],
        ].map(([k, v]) => (
          <div key={k} className="px-2 py-3">
            <p className="text-xs text-muted-foreground">{k}</p>
            <p className="mt-1 text-lg font-semibold tracking-[-0.02em] tabular">{v}</p>
          </div>
        ))}
      </div>
      <div className="flex h-36 items-end gap-3 px-4 pb-3 pt-5">
        {bands.map((b) => (
          <div key={b.label} className="flex flex-1 flex-col items-center gap-2">
            <div className="w-full rounded-sm bg-foreground/85" style={{ height: `${(b.n / max) * 88}px` }} />
            <span className="text-[10px] text-muted-foreground tabular">{b.label}</span>
          </div>
        ))}
      </div>
    </Frame>
  );
}
