'use client';

import * as React from 'react';
import Link from 'next/link';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { Panel } from '@/components/app/panel';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { PasswordChecklist, PasswordInput, authErrorMessage, passwordProblem } from '@/components/auth/auth-ui';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage, logDeveloperError } from '@/lib/error-handler';
import type { StudentNotificationSettings } from '@/lib/student/data';

export default function SettingsController({ initialSettings }: { initialSettings: StudentNotificationSettings }) {
  return (
    <div className="space-y-6">
      <AppearanceSection />
      <NotificationsSection initial={initialSettings} />
      <PasswordSection />
      <Panel title="Your details" description="Name, email, phone and photo live on your profile.">
        <Button variant="outline" asChild>
          <Link href="/studentdashboard/profile">Open profile</Link>
        </Button>
      </Panel>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Appearance                                                                  */
/* -------------------------------------------------------------------------- */

function AppearanceSection() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  const current = (theme === 'light' || theme === 'dark' ? theme : resolvedTheme) ?? 'dark';

  return (
    <Panel title="Appearance" description="Dark is the default. Your choice is kept on this device.">
      {mounted ? (
        <ToggleGroup
          type="single"
          value={current}
          onValueChange={(v) => v && setTheme(v)}
          variant="outline"
          aria-label="Theme"
        >
          <ToggleGroupItem value="light" className="px-4">
            <Sun className="size-4" />
            Light
          </ToggleGroupItem>
          <ToggleGroupItem value="dark" className="px-4">
            <Moon className="size-4" />
            Dark
          </ToggleGroupItem>
        </ToggleGroup>
      ) : (
        <Skeleton className="h-8 w-44" />
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Notifications                                                               */
/* -------------------------------------------------------------------------- */

const NOTIFICATION_ROWS: { key: keyof StudentNotificationSettings; title: string; description: string }[] = [
  {
    key: 'assessmentNotifications',
    title: 'Exams',
    description: 'When a teacher assigns you an exam or opens an exam window.',
  },
  {
    key: 'assignmentNotifications',
    title: 'Assignments',
    description: 'New assignments, due dates and marks for work you have submitted.',
  },
  {
    key: 'announcementNotifications',
    title: 'Announcements',
    description: 'Notices your school publishes for everyone.',
  },
];

function NotificationsSection({ initial }: { initial: StudentNotificationSettings }) {
  const [settings, setSettings] = React.useState(initial);
  const [saving, setSaving] = React.useState<string | null>(null);

  async function toggle(key: keyof StudentNotificationSettings, value: boolean) {
    const previous = settings;
    const next = { ...settings, [key]: value };
    setSettings(next);
    setSaving(key);
    try {
      await api.patch('/api/proxy/api/student/settings/notifications', next);
      toast.success(value ? 'You’ll get these notifications' : 'These notifications are off');
    } catch (err) {
      logDeveloperError(err, { action: 'update', feature: 'student_notification_settings' });
      setSettings(previous);
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
    } finally {
      setSaving(null);
    }
  }

  return (
    <Panel title="Notifications" description="Choose what EDUsphere tells you about." flush>
      <ul className="divide-y">
        {NOTIFICATION_ROWS.map((row) => (
          <li key={row.key} className="flex items-start justify-between gap-4 px-4 py-4 md:px-5">
            <div className="min-w-0">
              <p className="text-sm font-medium">{row.title}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{row.description}</p>
            </div>
            <Switch
              checked={settings[row.key]}
              disabled={saving !== null}
              onCheckedChange={(checked) => void toggle(row.key, checked)}
              aria-label={`${row.title} notifications`}
              className="mt-0.5 shrink-0"
            />
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Password                                                                    */
/* -------------------------------------------------------------------------- */

function PasswordSection() {
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const problem = passwordProblem(newPassword);
    if (problem) {
      setError(problem);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The two new passwords don’t match.');
      return;
    }

    setSaving(true);
    try {
      await api.patch('/api/proxy/api/student/change-password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password changed. Use the new one next time you sign in.');
    } catch (err) {
      logDeveloperError(err, { action: 'update', feature: 'student_change_password' });
      setError(authErrorMessage(err, 'update'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel title="Password" description="You stay signed in on this device after changing it.">
      <form onSubmit={onSubmit} className="max-w-md">
        <FieldGroup className="gap-4">
          <Field>
            <FieldLabel htmlFor="current-password">Current password</FieldLabel>
            <PasswordInput
              id="current-password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="new-password">New password</FieldLabel>
            <PasswordInput
              id="new-password"
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <PasswordChecklist value={newPassword} className="mt-1" />
          </Field>
          <Field>
            <FieldLabel htmlFor="confirm-password">Confirm new password</FieldLabel>
            <PasswordInput
              id="confirm-password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <FieldDescription>Type the new password again so a typo can’t lock you out.</FieldDescription>
          </Field>
          {error && <FieldError>{error}</FieldError>}
          <div>
            <Button type="submit" disabled={saving}>
              {saving && <Spinner />}
              Change password
            </Button>
          </div>
        </FieldGroup>
      </form>
    </Panel>
  );
}
