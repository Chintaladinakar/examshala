'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/app/page-header';
import { Panel } from '@/components/app/panel';
import { PrincipalOnly } from '@/components/app/principal-only';
import { ErrorState } from '@/components/app/states';
import { AuditPanel } from '@/components/school/settings/audit-panel';
import type { PrincipalSettings, WorkspaceProfile } from '@/components/school/settings/settings-model';
import { ClassesPanel, SubjectsPanel, type DepartmentOption } from '@/components/school/settings/structure-panels';
import {
  AcademicYearPanel,
  AppearancePanel,
  InstitutionProfilePanel,
} from '@/components/school/settings/workspace-panels';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '@/lib/api';
import { serverErrorMessage } from '@/lib/error-handler';

type Tab = 'workspace' | 'structure' | 'activity';

/**
 * Workspace settings. Each group of fields saves on its own, so a half-typed
 * address never travels with a change to the academic year.
 */
export default function PrincipalSettingsPage() {
  const { principalMode } = useSchool();
  const router = useRouter();

  const [data, setData] = React.useState<PrincipalSettings | null>(null);
  const [departments, setDepartments] = React.useState<DepartmentOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);
  const [tab, setTab] = React.useState<Tab>('workspace');

  const load = React.useCallback(async (keepData: boolean) => {
    if (keepData) setRefreshing(true);
    else setLoading(true);
    try {
      const [settings, departmentRows] = await Promise.all([
        api.get<PrincipalSettings>('/api/principal/settings'),
        api
          .get<DepartmentOption[]>('/api/principal/departments')
          .catch(() => [] as DepartmentOption[]),
      ]);
      setData(settings);
      setDepartments(
        (Array.isArray(departmentRows) ? departmentRows : []).map((row) => ({ id: row.id, name: row.name }))
      );
      setError(null);
    } catch (err) {
      if (keepData) toast.error(serverErrorMessage(err, 'load'));
      else setError(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    if (!principalMode) {
      setLoading(false);
      return;
    }
    void load(false);
  }, [principalMode, load]);

  /** Keeps the loaded copy in step with a saved panel, without a reload. */
  function applyWorkspacePatch(patch: Partial<WorkspaceProfile>, nameChanged: boolean) {
    setData((prev) => (prev ? { ...prev, workspace: { ...prev.workspace, ...patch } } : prev));
    // The sidebar reads the workspace name from the server layout.
    if (nameChanged) router.refresh();
  }

  if (!principalMode) {
    return <PrincipalOnly title="Settings" what="Configuring the workspace" />;
  }

  return (
    <>
      <PageHeader
        title="Settings"
        description="The institution's profile, its classes and subjects, and a log of what everyone changed."
        actions={
          <Button
            variant="ghost"
            size="icon"
            type="button"
            aria-label="Refresh"
            onClick={() => void load(true)}
            disabled={loading || refreshing}
          >
            <RotateCw className={refreshing ? 'animate-spin' : undefined} />
          </Button>
        }
      >
        <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
          <TabsList>
            <TabsTrigger value="workspace">Workspace</TabsTrigger>
            <TabsTrigger value="structure">Classes and subjects</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>
        </Tabs>
      </PageHeader>

      {error && !data ? (
        <Panel>
          <ErrorState error={error} title="Settings didn’t load" onRetry={() => void load(false)} />
        </Panel>
      ) : loading || !data ? (
        <SettingsSkeleton />
      ) : (
        <div className="space-y-6">
          {tab === 'workspace' && (
            <>
              <InstitutionProfilePanel workspace={data.workspace} onSaved={applyWorkspacePatch} />
              <AcademicYearPanel
                settings={data.academicSettings}
                workspaceName={data.workspace.name}
                onSaved={(patch) =>
                  setData((prev) =>
                    prev
                      ? {
                          ...prev,
                          academicSettings: {
                            academicYear: patch.academicYear.trim() || null,
                            term: patch.term.trim() || null,
                            semester: patch.semester.trim() || null,
                          },
                        }
                      : prev
                  )
                }
              />
              <AppearancePanel />
            </>
          )}

          {tab === 'structure' && (
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <ClassesPanel
                classes={data.classes}
                departments={departments}
                onChanged={() => void load(true)}
              />
              <SubjectsPanel subjects={data.subjects} onChanged={() => void load(true)} />
            </div>
          )}

          {tab === 'activity' && <AuditPanel logs={data.auditLogs} loading={refreshing} />}
        </div>
      )}
    </>
  );
}

function SettingsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading settings">
      <Panel>
        <div className="space-y-4">
          <Skeleton className="h-3.5 w-40" />
          <Skeleton className="h-8 w-full" />
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
          <Skeleton className="h-8 w-full" />
        </div>
      </Panel>
      <Panel>
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      </Panel>
    </div>
  );
}
