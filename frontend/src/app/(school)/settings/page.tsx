'use client';

import * as React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { Panel, PanelSection } from '@/components/app/panel';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState } from '@/components/app/states';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useResource } from '@/hooks/use-resource';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';

type NotificationPrefs = {
  emailAssignmentSubmitted: boolean;
  emailExamCompleted: boolean;
  emailAnnouncements: boolean;
  emailMessages: boolean;
  inAppNotifications: boolean;
};

const PREFS: { key: keyof NotificationPrefs; label: string; description: string }[] = [
  {
    key: 'inAppNotifications',
    label: 'In-app notifications',
    description: 'Show updates in the bell menu while you are signed in.',
  },
  {
    key: 'emailAssignmentSubmitted',
    label: 'Assignment submitted',
    description: 'Email me when a student hands in an assignment.',
  },
  {
    key: 'emailExamCompleted',
    label: 'Exam completed',
    description: 'Email me when a student finishes an exam.',
  },
  {
    key: 'emailAnnouncements',
    label: 'Announcements',
    description: 'Email me when an announcement is posted to this workspace.',
  },
  { key: 'emailMessages', label: 'Messages', description: 'Email me when someone sends me a message.' },
];

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Appearance, notifications and your password." />
      <div className="max-w-3xl space-y-6">
        <AppearancePanel />
        <NotificationsPanel />
        <PasswordPanel />
      </div>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Appearance                                                                  */
/* -------------------------------------------------------------------------- */

function AppearancePanel() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  const value = mounted ? (resolvedTheme === 'light' ? 'light' : 'dark') : 'dark';

  return (
    <Panel title="Appearance" description="This choice is remembered on this device.">
      <ToggleGroup
        type="single"
        variant="outline"
        value={value}
        onValueChange={(next) => next && setTheme(next)}
        aria-label="Theme"
        className="w-full max-w-xs"
      >
        <ToggleGroupItem
          value="light"
          aria-label="Light theme"
          className="flex-1 data-[state=on]:border-ring data-[state=on]:bg-accent"
        >
          <Sun />
          Light
        </ToggleGroupItem>
        <ToggleGroupItem
          value="dark"
          aria-label="Dark theme"
          className="flex-1 data-[state=on]:border-ring data-[state=on]:bg-accent"
        >
          <Moon />
          Dark
        </ToggleGroupItem>
      </ToggleGroup>
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Notifications                                                               */
/* -------------------------------------------------------------------------- */

function NotificationsPanel() {
  const { data, error, loading, reload, setData } = useResource<NotificationPrefs>('/api/settings/notifications');
  const [saving, setSaving] = React.useState<keyof NotificationPrefs | null>(null);

  async function toggle(key: keyof NotificationPrefs, next: boolean) {
    if (!data) return;
    const previous = data[key];
    setData({ ...data, [key]: next });
    setSaving(key);
    try {
      // The endpoint merges a partial body, so one switch sends one field.
      const updated = await api.patch<NotificationPrefs>('/api/settings/notifications', { [key]: next });
      setData((current) => (current ? { ...current, ...updated } : updated));
    } catch (err) {
      setData((current) => (current ? { ...current, [key]: previous } : current));
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
    } finally {
      setSaving(null);
    }
  }

  return (
    <Panel title="Notifications" description="Choose what EDUsphere tells you about." flush>
      {loading ? (
        <div className="divide-y" aria-busy="true" aria-label="Loading preferences">
          {PREFS.map((p) => (
            <div key={p.key} className="flex items-center justify-between gap-6 px-4 py-4 md:px-5">
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-40" />
                <Skeleton className="h-3 w-64 max-w-full" />
              </div>
              <Skeleton className="h-5 w-9 rounded-full" />
            </div>
          ))}
        </div>
      ) : error || !data ? (
        <ErrorState
          error={error}
          title="Preferences didn’t load"
          onRetry={() => void reload()}
        />
      ) : (
        <ul className="divide-y">
          {PREFS.map((pref) => (
            <li key={pref.key} className="flex items-center justify-between gap-6 px-4 py-4 md:px-5">
              <div className="min-w-0">
                <label htmlFor={`pref-${pref.key}`} className="block text-sm font-medium">
                  {pref.label}
                </label>
                <p className="mt-0.5 text-xs text-muted-foreground">{pref.description}</p>
              </div>
              <Switch
                id={`pref-${pref.key}`}
                checked={data[pref.key]}
                disabled={saving === pref.key}
                onCheckedChange={(next) => void toggle(pref.key, next)}
              />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Password                                                                    */
/* -------------------------------------------------------------------------- */

function PasswordPanel() {
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldError(null);

    if (newPassword !== confirmPassword) {
      setFieldError('The two new passwords don’t match.');
      return;
    }

    setSaving(true);
    try {
      await api.patch('/api/settings/password', { currentPassword, newPassword });
      toast.success('Password changed');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      const message = getUserFriendlyErrorMessage(err, { action: 'update' });
      setFieldError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel title="Password" description="You stay signed in on this device after changing it." flush>
      <PanelSection>
        <form onSubmit={onSubmit} className="space-y-5">
          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="current-password">Current password</FieldLabel>
              <Input
                id="current-password"
                type="password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="new-password">New password</FieldLabel>
                <Input
                  id="new-password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <FieldDescription>
                  At least 8 characters, with an uppercase letter, a lowercase letter and a digit.
                </FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="confirm-password">Confirm new password</FieldLabel>
                <Input
                  id="confirm-password"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </Field>
            </div>
            {fieldError && <FieldError errors={[{ message: fieldError }]} />}
          </FieldGroup>

          <div className="flex justify-end">
            <Button type="submit" disabled={saving || !currentPassword || !newPassword || !confirmPassword}>
              {saving && <Spinner />}
              Change password
            </Button>
          </div>
        </form>
      </PanelSection>
    </Panel>
  );
}
