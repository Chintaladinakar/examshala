'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { hasAnswer, type AttemptQuestion } from './types';

export type PaletteCounts = { answered: number; unanswered: number; flagged: number };

export function paletteCounts(
  questions: AttemptQuestion[],
  answers: Record<string, unknown>,
  flags: Record<string, boolean>
): PaletteCounts {
  let answered = 0;
  let flagged = 0;
  for (const q of questions) {
    if (hasAnswer(answers[q.questionId])) answered += 1;
    if (flags[q.questionId]) flagged += 1;
  }
  return { answered, unanswered: questions.length - answered, flagged };
}

export function QuestionPalette({
  questions,
  answers,
  flags,
  currentIndex,
  onSelect,
  className,
  big = false,
}: {
  questions: AttemptQuestion[];
  answers: Record<string, unknown>;
  flags: Record<string, boolean>;
  currentIndex: number;
  onSelect: (index: number) => void;
  className?: string;
  /** Phone sheet: taller cells so every target clears 44px. */
  big?: boolean;
}) {
  const counts = paletteCounts(questions, answers, flags);

  return (
    <div className={className}>
      <p className="mb-3 text-xs text-muted-foreground">
        {counts.answered} of {questions.length} answered
      </p>
      <div className={cn('grid gap-1.5', big ? 'grid-cols-6' : 'grid-cols-5')}>
        {questions.map((q, index) => {
          const answered = hasAnswer(answers[q.questionId]);
          const flagged = flags[q.questionId];
          const current = index === currentIndex;
          return (
            <button
              key={q.questionId}
              type="button"
              onClick={() => onSelect(index)}
              aria-current={current ? 'true' : undefined}
              aria-label={`Question ${index + 1}${answered ? ', answered' : ', not answered'}${flagged ? ', marked for review' : ''}`}
              className={cn(
                'flex items-center justify-center rounded-md border text-[11px] tabular outline-none transition-colors',
                big ? 'h-11' : 'h-11 md:h-8',
                answered ? 'border-transparent bg-foreground text-background' : 'text-muted-foreground hover:bg-accent',
                flagged && !answered && 'border-warning text-warning',
                flagged && answered && 'border-warning',
                current && 'ring-2 ring-foreground ring-offset-2 ring-offset-card',
                'focus-visible:ring-2 focus-visible:ring-ring'
              )}
            >
              {index + 1}
            </button>
          );
        })}
      </div>
      <div className="mt-4 space-y-1.5 text-[11px] text-muted-foreground">
        <p className="flex items-center gap-2">
          <span aria-hidden="true" className="size-2.5 rounded-sm bg-foreground" />
          Answered ({counts.answered})
        </p>
        <p className="flex items-center gap-2">
          <span aria-hidden="true" className="size-2.5 rounded-sm border" />
          Not answered ({counts.unanswered})
        </p>
        <p className="flex items-center gap-2">
          <span aria-hidden="true" className="size-2.5 rounded-sm border border-warning" />
          Marked for review ({counts.flagged})
        </p>
      </div>
    </div>
  );
}
