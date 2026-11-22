'use client';

import * as React from 'react';
import { useParams } from 'next/navigation';
import { ExamOverview } from '@/components/student/exam/exam-overview';

/**
 * Pre-exam overview. The attempt (and the clock) only starts on
 * `/studentdashboard/exams/live/[id]`, so reading this page costs no time.
 */
export default function StudentExamOverviewPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === 'string' ? params.id : '';
  return <ExamOverview examId={id} />;
}
