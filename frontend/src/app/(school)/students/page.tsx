'use client';

import * as React from 'react';
import { MailCheck, MoreHorizontal, Plus, RotateCw, UserMinus, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { CredentialReveal } from '@/components/app/credential-reveal';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { useSchool } from '@/components/shell/school-shell';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '@/lib/api';
import { initialsFor } from '@/lib/client-auth';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { pluralize } from '@/lib/format';

type ClassLite = { id: string; name: string };
type StudentRow = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  status: string;
  class: ClassLite | null;
};

const ALL = '__all__';
const NONE = '__none__';

export default function StudentsPage() {
  const { isPrincipal } = useSchool();
  const canManage = isPrincipal;

  const [students, setStudents] = React.useState<StudentRow[]>([]);
  const [classes, setClasses] = React.useState<ClassLite[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [classFilter, setClassFilter] = React.useState(ALL);
  const [addOpen, setAddOpen] = React.useState(false);
  const [toToggle, setToToggle] = React.useState<StudentRow | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [studentData, classData] = await Promise.all([
        api.get<StudentRow[]>('/api/students'),
        api.get<{ id: string; name: string }[]>('/api/classes'),
      ]);
      setStudents(Array.isArray(studentData) ? studentData : []);
      setClasses((Array.isArray(classData) ? classData : []).map((c) => ({ id: c.id, name: c.name })));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const matchText = !q || `${s.name} ${s.email}`.toLowerCase().includes(q);
      const matchClass =
        classFilter === ALL || (classFilter === NONE ? !s.class : s.class?.id === classFilter);
      return matchText && matchClass;
    });
  }, [students, search, classFilter]);

  async function toggleActive(student: StudentRow) {
    try {
      const updated = await api.patch<{ id: string; isActive: boolean }>('/api/students/status', {
        studentId: student.id,
        isActive: !student.isActive,
      });
      setStudents((prev) => prev.map((s) => (s.id === student.id ? { ...s, isActive: updated.isActive } : s)));
      toast.success(updated.isActive ? `${student.name} can sign in again` : `${student.name} is deactivated`);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
      throw err;
    }
  }

  async function assignClass(student: StudentRow, nextClassId: string) {
    const classId = nextClassId === NONE ? null : nextClassId;
    const previous = student.class;
    const klass = classes.find((c) => c.id === classId) ?? null;
    setStudents((prev) => prev.map((s) => (s.id === student.id ? { ...s, class: klass } : s)));
    try {
      await api.patch('/api/students/class', { studentId: student.id, classId });
      toast.success(klass ? `${student.name} moved to ${klass.name}` : `${student.name} removed from class`);
    } catch (err) {
      setStudents((prev) => prev.map((s) => (s.id === student.id ? { ...s, class: previous } : s)));
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
    }
  }

  const columns = canManage ? 5 : 4;
  const activeCount = students.filter((s) => s.isActive).length;

  return (
    <>
      <PageHeader
        title="Students"
        description={
          loading
            ? 'Everyone enrolled in this workspace.'
            : `${pluralize(students.length, 'student')} enrolled, ${activeCount} active.`
        }
        actions={
          <Button onClick={() => setAddOpen(true)}>
            <Plus />
            Add student
          </Button>
        }
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search by name or email" />
        <Select value={classFilter} onValueChange={setClassFilter}>
          <SelectTrigger className="w-44" aria-label="Filter by class">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All classes</SelectItem>
            <SelectItem value={NONE}>No class</SelectItem>
            {classes.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="ghost" size="icon" onClick={() => void load()} aria-label="Refresh" className="ml-auto">
          <RotateCw className={loading ? 'animate-spin' : undefined} />
        </Button>
      </Toolbar>

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} onRetry={() => void load()} />
        </TableFrame>
      ) : (
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Name</TableHead>
                <TableHead>Class</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Email</TableHead>
                {canManage && <TableHead className="w-12 pr-4" aria-label="Actions" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoadingRows columns={columns} />
              ) : filtered.length === 0 ? (
                students.length === 0 ? (
                  <TableEmptyRow
                    columns={columns}
                    title="No students yet"
                    description="Add students one at a time, or link an existing EDUsphere account with its email or ID."
                    action={
                      <Button variant="outline" onClick={() => setAddOpen(true)}>
                        <UserPlus />
                        Add student
                      </Button>
                    }
                  />
                ) : (
                  <TableEmptyRow
                    columns={columns}
                    title="No students match"
                    description="Try a different name, or clear the class filter."
                    action={
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setSearch('');
                          setClassFilter(ALL);
                        }}
                      >
                        Clear filters
                      </Button>
                    }
                  />
                )
              ) : (
                filtered.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="pl-4">
                      <div className="flex items-center gap-3">
                        <Avatar className="size-7 rounded-md">
                          <AvatarFallback className="rounded-md text-[11px]">{initialsFor(s.name)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate font-medium">{s.name}</p>
                          <p className="truncate text-xs text-muted-foreground md:hidden">{s.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {canManage ? (
                        <Select value={s.class?.id ?? NONE} onValueChange={(v) => void assignClass(s, v)}>
                          <SelectTrigger size="sm" className="h-7 w-40 border-transparent bg-transparent px-2 shadow-none hover:border-border dark:bg-transparent" aria-label={`Class for ${s.name}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NONE}>Unassigned</SelectItem>
                            {classes.map((c) => (
                              <SelectItem key={c.id} value={c.id}>
                                {c.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <span className={s.class ? undefined : 'text-muted-foreground'}>{s.class?.name ?? 'Unassigned'}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={s.isActive ? 'active' : 'inactive'} />
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">{s.email}</TableCell>
                    {canManage && (
                      <TableCell className="pr-4 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${s.name}`}>
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              variant={s.isActive ? 'destructive' : 'default'}
                              onSelect={() => setToToggle(s)}
                            >
                              {s.isActive ? <UserMinus /> : <UserPlus />}
                              {s.isActive ? 'Deactivate' : 'Reactivate'}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableFrame>
      )}

      <AddStudentDialog open={addOpen} onOpenChange={setAddOpen} classes={classes} onAdded={() => void load()} />

      <ConfirmDialog
        open={toToggle !== null}
        onOpenChange={(o) => !o && setToToggle(null)}
        title={toToggle?.isActive ? `Deactivate ${toToggle?.name}?` : `Reactivate ${toToggle?.name}?`}
        description={
          toToggle?.isActive
            ? 'They won’t be able to sign in or take exams until you reactivate them. Their results and history stay.'
            : 'They’ll be able to sign in again with their existing password.'
        }
        confirmLabel={toToggle?.isActive ? 'Deactivate' : 'Reactivate'}
        destructive={toToggle?.isActive}
        onConfirm={async () => {
          if (toToggle) await toggleActive(toToggle);
        }}
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Add student                                                                 */
/* -------------------------------------------------------------------------- */

type AddResult =
  | { kind: 'password'; email: string; password: string }
  | { kind: 'emailed'; email: string }
  | null;

function AddStudentDialog({
  open,
  onOpenChange,
  classes,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classes: ClassLite[];
  onAdded: () => void;
}) {
  const [mode, setMode] = React.useState<'create' | 'associate'>('create');
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [uniqueId, setUniqueId] = React.useState('');
  const [classId, setClassId] = React.useState(NONE);
  const [submitting, setSubmitting] = React.useState(false);
  const [result, setResult] = React.useState<AddResult>(null);

  function reset() {
    setMode('create');
    setName('');
    setEmail('');
    setUniqueId('');
    setClassId(NONE);
    setResult(null);
  }

  function close(next: boolean) {
    if (submitting) return;
    onOpenChange(next);
    if (!next) window.setTimeout(reset, 200);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const cls = classId === NONE ? undefined : classId;
    try {
      const payload =
        mode === 'associate'
          ? { mode: 'associate', uniqueId: uniqueId.trim(), classId: cls }
          : { mode: 'create', name: name.trim(), email: email.trim(), classId: cls };
      const res = await api.post<{ generatedPassword?: string; credentialDelivery?: string }>('/api/students', payload);
      onAdded();
      if (mode === 'create' && res?.generatedPassword) {
        setResult({ kind: 'password', email: email.trim(), password: res.generatedPassword });
      } else if (mode === 'create' && res?.credentialDelivery === 'email') {
        setResult({ kind: 'emailed', email: email.trim() });
      } else {
        toast.success(mode === 'associate' ? 'Student linked to this workspace' : 'Student added');
        close(false);
      }
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'create' }));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        {result?.kind === 'password' ? (
          <>
            <DialogHeader>
              <DialogTitle>Student added</DialogTitle>
              <DialogDescription>Give these sign-in details to the student.</DialogDescription>
            </DialogHeader>
            <CredentialReveal email={result.email} password={result.password} />
            <DialogFooter>
              <Button onClick={() => close(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : result?.kind === 'emailed' ? (
          <>
            <DialogHeader>
              <div className="mb-2 flex size-10 items-center justify-center rounded-lg border">
                <MailCheck className="size-5" />
              </div>
              <DialogTitle>Invitation sent</DialogTitle>
              <DialogDescription>
                We emailed a sign-in link and temporary password to <span className="font-medium text-foreground">{result.email}</span>.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button onClick={() => close(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={onSubmit} className="space-y-5">
            <DialogHeader>
              <DialogTitle>Add a student</DialogTitle>
              <DialogDescription>Create a new account, or link a student who already uses EDUsphere.</DialogDescription>
            </DialogHeader>

            <Tabs value={mode} onValueChange={(v) => setMode(v as 'create' | 'associate')}>
              <TabsList className="w-full">
                <TabsTrigger value="create" className="flex-1">
                  New account
                </TabsTrigger>
                <TabsTrigger value="associate" className="flex-1">
                  Existing account
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <FieldGroup className="gap-4">
              {mode === 'create' ? (
                <>
                  <Field>
                    <FieldLabel htmlFor="student-name">Full name</FieldLabel>
                    <Input id="student-name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="student-email">Email</FieldLabel>
                    <Input
                      id="student-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </Field>
                </>
              ) : (
                <Field>
                  <FieldLabel htmlFor="student-uid">Email or EDUsphere ID</FieldLabel>
                  <Input
                    id="student-uid"
                    required
                    autoFocus
                    value={uniqueId}
                    onChange={(e) => setUniqueId(e.target.value)}
                    placeholder="student@email.com or ST-XXXXX"
                  />
                  <FieldDescription>The student keeps their existing password.</FieldDescription>
                </Field>
              )}
              <Field>
                <FieldLabel htmlFor="student-class">Class</FieldLabel>
                <Select value={classId} onValueChange={setClassId}>
                  <SelectTrigger id="student-class" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Assign later</SelectItem>
                    {classes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </FieldGroup>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => close(false)} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Spinner />}
                {mode === 'associate' ? 'Link student' : 'Add student'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
