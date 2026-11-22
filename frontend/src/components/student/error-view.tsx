'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Lock } from 'lucide-react';
import { EmptyState, ErrorState } from '@/components/app/states';
import { AppError } from '@/lib/error-handler';
import type { StudentErrorInfo } from '@/components/student/error-info';

/**
 * Error state for the student screens, which load their data in a server
 * component. 401 and 403 are shown as "no access" without a retry, because
 * retrying the same request cannot help; everything else retries by asking
 * the server component to run again.
 */
export function StudentErrorView({
  status,
  code,
  title = 'This didn’t load',
}: StudentErrorInfo & { title?: string }) {
  const router = useRouter();
  const [retrying, setRetrying] = React.useState(false);

  if (status === 401 || status === 403) {
    return (
      <EmptyState
        icon={Lock}
        title={status === 401 ? 'Your session has expired' : 'You don’t have access to this'}
        description={
          status === 401
            ? 'Sign in again to carry on.'
            : 'Ask your school to add you to this workspace, then open this page again.'
        }
        bordered
      />
    );
  }

  const error = new AppError('Request failed', {
    kind: typeof status === 'number' ? 'http' : 'unknown',
    status,
    code,
  });

  return (
    <div className="rounded-xl border bg-card">
      <ErrorState
        error={error}
        title={title}
        action="load"
        onRetry={() => {
          setRetrying(true);
          router.refresh();
          window.setTimeout(() => setRetrying(false), 1200);
        }}
        className={retrying ? 'opacity-60' : undefined}
      />
    </div>
  );
}
