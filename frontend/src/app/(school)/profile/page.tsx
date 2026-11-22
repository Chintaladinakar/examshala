'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { DetailList, Panel, PanelSection } from '@/components/app/panel';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { useUser } from '@/context/UserContext';
import { useResource } from '@/hooks/use-resource';
import { api } from '@/lib/api';
import { initialsFor, roleLabel } from '@/lib/client-auth';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';

type Membership = { id: string; name: string; role: string };

type Profile = {
  id: string;
  name: string;
  email: string;
  role: string;
  mode: string | null;
  workspaceId: string | null;
  workspaceName: string;
  workspaces?: Membership[];
};

export default function ProfilePage() {
  const router = useRouter();
  const { loadProfile } = useUser();
  const { data, error, loading, reload, setData } = useResource<Profile>('/api/school/profile');

  const [name, setName] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (data) setName(data.name ?? '');
  }, [data]);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    const next = name.trim();
    if (!data || !next || next === data.name) return;
    setSaving(true);
    try {
      await api.patch('/api/school/profile', { name: next });
      setData({ ...data, name: next });
      toast.success('Name updated');
      await loadProfile().catch(() => null);
      // The sidebar reads the name from the server layout, so re-render it.
      router.refresh();
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <>
        <PageHeader title="Profile" description="Your account and workspace memberships." />
        <div className="max-w-3xl space-y-6" aria-busy="true" aria-label="Loading profile">
          <Panel>
            <div className="flex items-center gap-4">
              <Skeleton className="size-11 rounded-full" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-56 max-w-full" />
              </div>
            </div>
          </Panel>
          <Panel>
            <div className="space-y-4">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          </Panel>
        </div>
      </>
    );
  }

  if (error || !data) {
    return (
      <>
        <PageHeader title="Profile" description="Your account and workspace memberships." />
        <div className="max-w-3xl">
          <Panel>
            <ErrorState error={error} title="Your profile didn’t load" onRetry={() => void reload()} />
          </Panel>
        </div>
      </>
    );
  }

  const memberships = data.workspaces ?? [];
  const unchanged = name.trim() === data.name || name.trim().length === 0;

  return (
    <>
      <PageHeader title="Profile" description="Your account and workspace memberships." />

      <div className="max-w-3xl space-y-6">
        <Panel>
          <div className="flex items-center gap-4">
            <Avatar className="size-11">
              <AvatarFallback>{initialsFor(data.name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{data.name || 'Unnamed account'}</p>
              <p className="truncate text-xs text-muted-foreground">{data.email}</p>
            </div>
            <StatusBadge tone="strong" dot={false} className="ml-auto">
              {roleLabel(data.role, data.mode)}
            </StatusBadge>
          </div>
        </Panel>

        <Panel title="Your details" description="Your name is what students and colleagues see." flush>
          <PanelSection>
            <form onSubmit={saveName} className="space-y-5">
              <FieldGroup className="gap-4">
                <Field>
                  <FieldLabel htmlFor="profile-name">Full name</FieldLabel>
                  <Input
                    id="profile-name"
                    required
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="profile-email">Email</FieldLabel>
                  <Input
                    id="profile-email"
                    type="email"
                    value={data.email}
                    readOnly
                    aria-readonly="true"
                    className="bg-muted/50 text-muted-foreground"
                  />
                  <FieldDescription>
                    Your email identifies your account and can only be changed by a platform administrator.
                  </FieldDescription>
                </Field>
              </FieldGroup>
              <div className="flex justify-end">
                <Button type="submit" disabled={saving || unchanged}>
                  {saving && <Spinner />}
                  Save name
                </Button>
              </div>
            </form>
          </PanelSection>
        </Panel>

        <Panel title="Account">
          <DetailList
            items={[
              { label: 'Role', value: roleLabel(data.role, data.mode) },
              { label: 'Workspace', value: data.workspaceName || 'Not assigned' },
              {
                label: 'EDUsphere ID',
                value: (
                  <span className="flex items-center gap-1.5">
                    <code className="font-mono text-xs select-all">{data.id}</code>
                    <CopyButton value={data.id} className="size-6" aria-label="Copy your EDUsphere ID" />
                  </span>
                ),
              },
            ]}
          />
        </Panel>

        <Panel
          title="Workspaces"
          description="Institutions you belong to. Switch between them from the account menu."
          flush
        >
          {memberships.length === 0 ? (
            <div className="px-4 py-5 text-sm text-muted-foreground md:px-5">
              You are not a member of any workspace yet.
            </div>
          ) : (
            <ul className="divide-y">
              {memberships.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-4 px-4 py-3 md:px-5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{m.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{roleLabel(m.role)}</p>
                  </div>
                  {m.id === data.workspaceId && (
                    <StatusBadge tone="success" dot={false}>
                      Current
                    </StatusBadge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
