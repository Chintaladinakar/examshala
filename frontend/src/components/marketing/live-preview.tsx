'use client';

import * as React from 'react';
import { ExamAttemptPreview } from '@/components/shell/product-preview';
import { formatClock } from '@/lib/format';

const TOTAL = 45 * 60;
const START = 42 * 60 + 18;

/**
 * The hero's one authored moment: the attempt screen running in real time.
 * The clock counts down, the time rule drains, and the autosave label resets
 * every few seconds as if a student just answered. Static under reduced motion.
 */
export function LiveExamPreview({ className }: { className?: string }) {
  const [remaining, setRemaining] = React.useState(START);
  const [savedAgo, setSavedAgo] = React.useState(2);
  const [selected, setSelected] = React.useState(1);

  React.useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let tick = 0;
    const id = window.setInterval(() => {
      tick += 1;
      setRemaining((r) => (r > 60 ? r - 1 : START));
      setSavedAgo((s) => s + 1);
      if (tick % 9 === 0) {
        setSelected((s) => (s === 1 ? 2 : 1));
        setSavedAgo(0);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <ExamAttemptPreview
      className={className}
      clock={formatClock(remaining)}
      savedLabel={savedAgo === 0 ? 'Saving…' : `Saved ${savedAgo}s ago`}
      timeShare={(remaining / TOTAL) * 100}
      selected={selected}
    />
  );
}
