'use client';

import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState } from '@/components/app/states';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';

/**
 * Shown on a principal-only screen opened in teaching mode or by a teacher.
 *
 * Lives here rather than beside the people screens because around nine screens
 * across the app now use it. It is a whole-page state, so it renders its own
 * heading: the page should return this instead of its normal content.
 */
export function PrincipalOnly({ title, what }: { title: string; what: string }) {
  const { homeHref } = useSchool();
  return (
    <>
      <PageHeader title={title} />
      <EmptyState
        bordered
        icon={ShieldAlert}
        title="Only the principal can open this"
        description={`${what} is part of the principal's workspace tools. Switch back to the principal view from the sidebar, or ask your principal to make the change.`}
        action={
          <Button variant="outline" asChild>
            <Link href={homeHref}>Go to dashboard</Link>
          </Button>
        }
      />
    </>
  );
}
