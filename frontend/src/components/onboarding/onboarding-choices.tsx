'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Building2, ChevronRight, KeyRound } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { Panel } from '@/components/app/panel';
import { ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useResource } from '@/hooks/use-resource';
import { formatDate } from '@/lib/format';
import type { WorkspaceRequest } from './workspace-request-status';

type Option = {
  href: string;
  title: string;
  description: string;
  icon: typeof KeyRound;
};

/**
 * The fork for a signed-in account that belongs to no workspace yet. Two real
 * journeys start here: joining an institution that already uses EDUsphere, and
 * asking for a workspace for one that doesn't. Anyone can do either — the
 * platform decides nothing from the role on the account, since approving a
 * workspace request is what makes someone a principal.
 */
export function OnboardingChoices() {
  const { data, error, loading, reload } = useResource<WorkspaceRequest[]>('/api/principal/workspace-request');

  const current = Array.isArray(data) ? data[0] : undefined;
  const status = current?.status?.toUpperCase();
  const inReview = status === 'PENDING';

  const options: Option[] = [
    {
      href: '/workspace/join',
      title: 'Join an institution',
      description:
        'Enter the join code from the principal. They approve the request, and then your classes, exams and results appear.',
      icon: KeyRound,
    },
  ];
  if (!inReview) {
    options.push({
      href: '/workspace/request',
      title: 'Start an institution',
      description:
        'Ask for a workspace for a school, college or coaching institute. A platform administrator reviews the request, and you become its principal.',
      icon: Building2,
    });
  }

  return (
    <>
      <PageHeader
        title="Join or start an institution"
        description="An institution on EDUsphere is a workspace. You need to belong to one before classes, exams and results appear."
      />

      <div className="space-y-6">
        {loading && (
          <Panel>
            <div className="space-y-3" aria-busy="true" aria-label="Loading">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-4 w-full" />
            </div>
          </Panel>
        )}

        {!loading && !!error && <ErrorState compact error={error} action="load" onRetry={() => void reload()} />}

        {!loading && current && (
          <Panel
            title={current.name}
            description={`Workspace request sent ${formatDate(current.createdAt)}`}
            action={<StatusBadge status={current.status} />}
          >
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {status === 'PENDING'
                  ? 'A platform administrator is reviewing it. You will get an email when there is a decision.'
                  : status === 'ACTIVE'
                    ? 'It was approved. Finish setting the workspace up and you can invite your teachers.'
                    : 'It was not approved. You can send a new request with corrected details.'}
              </p>
              <Button asChild variant={status === 'ACTIVE' ? 'default' : 'outline'}>
                <Link href={status === 'ACTIVE' ? '/workspace/setup' : '/workspace/status'}>
                  {status === 'ACTIVE' ? 'Set up the workspace' : 'View the request'}
                  <ArrowRight />
                </Link>
              </Button>
            </div>
          </Panel>
        )}

        <Panel flush>
          <ul className="divide-y">
            {options.map((option) => (
              <li key={option.href}>
                <Link
                  href={option.href}
                  className="flex items-start gap-3 px-4 py-4 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 md:px-5"
                >
                  <option.icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block text-sm font-medium">{option.title}</span>
                    <span className="block text-sm text-muted-foreground">{option.description}</span>
                  </span>
                  <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>

        <p className="text-sm text-muted-foreground">
          Not sure which applies to you? Ask your institution whether it already uses EDUsphere. If it does, they have a
          join code for you.
        </p>
      </div>
    </>
  );
}
