'use client';

import * as React from 'react';
import { useParams } from 'next/navigation';
import { AssignmentDetail } from '@/components/student/assignments/assignment-detail';

export default function StudentAssignmentPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === 'string' ? params.id : '';
  return <AssignmentDetail assignmentId={id} />;
}
