import * as React from 'react';
import { PageHeader } from '@/components/app/page-header';
import { ExamsListInteractive } from '@/components/student/ExamsListInteractive';

export default function StudentExamsPage() {
  return (
    <>
      <PageHeader
        title="Exams"
        description="Everything set for your class: when it opens, how long you get, and what you scored."
      />
      <ExamsListInteractive />
    </>
  );
}
