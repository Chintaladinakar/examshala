'use client';

import * as React from 'react';
import { Library, MoreHorizontal, Pencil, Plus, RotateCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState } from '@/components/app/states';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { PrincipalOnly, serverMessage } from '@/components/school/people/people-shared';
import { DepartmentDialog, type Department } from '@/components/school/structure/department-dialog';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatDate, formatNumber, pluralize } from '@/lib/format';

export default function PrincipalDepartmentsPage() {
  const { principalMode } = useSchool();

  const [departments, setDepartments] = React.useState<Department[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [dialog, setDialog] = React.useState<{ editing: Department | null } | null>(null);
  const [toDelete, setToDelete] = React.useState<Department | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<Department[]>('/api/principal/departments');
      setDepartments(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (principalMode) void load();
    else setLoading(false);
  }, [principalMode, load]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? departments.filter((d) => d.name.toLowerCase().includes(q)) : departments;
  }, [departments, search]);

  async function remove(department: Department) {
    try {
      await api.delete(`/api/principal/departments/${encodeURIComponent(department.id)}`);
      setDepartments((prev) => prev.filter((d) => d.id !== department.id));
      toast.success(`${department.name} deleted`);
    } catch (err) {
      toast.error(serverMessage(err, 'delete'));
      throw err;
    }
  }

  if (!principalMode) {
    return <PrincipalOnly title="Departments" what="Managing departments" />;
  }

  const columns = 5;

  return (
    <>
      <PageHeader
        title="Departments"
        description="Departments group the classes and subjects they own."
        actions={
          <Button onClick={() => setDialog({ editing: null })}>
            <Plus />
            Add department
          </Button>
        }
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search departments" />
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
                <TableHead>Classes</TableHead>
                <TableHead>Subjects</TableHead>
                <TableHead className="hidden md:table-cell">Added</TableHead>
                <TableHead className="w-12 pr-4" aria-label="Actions" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoadingRows columns={columns} rows={4} />
              ) : filtered.length === 0 ? (
                departments.length === 0 ? (
                  <TableEmptyRow
                    columns={columns}
                    title="No departments yet"
                    description="Create a department such as Science or Commerce, then put its classes and subjects under it."
                    action={
                      <Button variant="outline" onClick={() => setDialog({ editing: null })}>
                        <Library />
                        Add department
                      </Button>
                    }
                  />
                ) : (
                  <TableEmptyRow
                    columns={columns}
                    title="No departments match"
                    description="Try a different name."
                    action={
                      <Button variant="ghost" onClick={() => setSearch('')}>
                        Clear search
                      </Button>
                    }
                  />
                )
              ) : (
                filtered.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="pl-4 font-medium">{d.name}</TableCell>
                    <TableCell className="tabular">{formatNumber(d.classCount)}</TableCell>
                    <TableCell className="tabular">{formatNumber(d.subjectCount)}</TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">
                      {formatDate(d.createdAt)}
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${d.name}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setDialog({ editing: d })}>
                            <Pencil />
                            Rename
                          </DropdownMenuItem>
                          <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(d)}>
                            <Trash2 />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableFrame>
      )}

      <DepartmentDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        editing={dialog?.editing ?? null}
        onSaved={(saved) =>
          setDepartments((prev) =>
            prev.some((d) => d.id === saved.id)
              ? prev.map((d) => (d.id === saved.id ? saved : d))
              : [...prev, saved].sort((a, b) => a.name.localeCompare(b.name))
          )
        }
      />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete ${toDelete?.name}?`}
        description={
          toDelete && (toDelete.classCount > 0 || toDelete.subjectCount > 0)
            ? `${pluralize(toDelete.classCount, 'class', 'classes')} and ${pluralize(
                toDelete.subjectCount,
                'subject'
              )} stay, but they lose this department and have to be reassigned.`
            : 'Nothing else is attached to it.'
        }
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (toDelete) await remove(toDelete);
        }}
      />
    </>
  );
}
