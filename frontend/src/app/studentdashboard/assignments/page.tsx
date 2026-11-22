import * as React from 'react';
import { PageHeader } from '@/components/app/page-header';
import { AssignmentsList } from '@/components/student/assignments/assignments-list';

export default function StudentAssignmentsPage() {
  return (
    <>
      <PageHeader
        title="Assignments"
        description="Work set for your class: when it is due, what it is out of, and how it will be marked."
      />
      <AssignmentsList />
    </>
  );
}
