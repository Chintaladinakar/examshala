'use client';

import * as React from 'react';
import { useParams } from 'next/navigation';
import { ExamAttemptRunner } from '@/components/student/ExamAttemptRunner';

/** The real attempt: opening this page starts or resumes the attempt server-side. */
export default function LiveExamPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === 'string' ? params.id : '';
  return <ExamAttemptRunner examId={id} />;
}
