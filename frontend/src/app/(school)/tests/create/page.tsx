'use client';

import Link from 'next/link';
import { FileText } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState } from '@/components/app/states';
import { Button } from '@/components/ui/button';

/**
 * Tests cannot be created: no endpoint accepts a new `Test` or assignment.
 * The route stays so older links keep working and explain where to go.
 */
export default function CreateTestPage() {
  return (
    <>
      <PageHeader title="New test" back={{ href: '/tests', label: 'Tests' }} />
      <EmptyState
        bordered
        icon={FileText}
        title="Tests can’t be created any more"
        description="Tests are the assessment format EDUsphere used before exams, and nothing in the platform accepts a new one. An exam does everything a test did: questions from your bank, a schedule, time limits, automatic marking and results."
        action={
          <Button asChild>
            <Link href="/exams">Build an exam instead</Link>
          </Button>
        }
      />
    </>
  );
}
