import * as React from 'react';
import { PageHeader } from '@/components/app/page-header';
import { MaterialsList } from '@/components/student/materials/materials-list';

export default function StudentMaterialsPage() {
  return (
    <>
      <PageHeader
        title="Study materials"
        description="Notes, slides, worksheets and links your teachers have published, grouped by subject."
      />
      <MaterialsList />
    </>
  );
}
