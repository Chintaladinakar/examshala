'use client';

import * as React from 'react';
import { FolderOpen, Plus, RotateCw, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState, ErrorState } from '@/components/app/states';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { MaterialCard } from '@/components/school/materials/material-card';
import { MaterialDialog } from '@/components/school/materials/material-dialog';
import {
  MATERIAL_TYPES,
  MAX_UPLOAD_BYTES,
  type ClassLite,
  type Material,
} from '@/components/school/materials/types';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { fileSize, pluralize } from '@/lib/format';
import { useUserStore } from '@/store/useUserStore';

const ALL = '__all__';
const NO_CLASS = '__none__';

export default function MaterialsPage() {
  const { isPrincipal } = useSchool();
  const myId = useUserStore((s) => s.user?.id);

  const [materials, setMaterials] = React.useState<Material[]>([]);
  const [classes, setClasses] = React.useState<ClassLite[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [classFilter, setClassFilter] = React.useState(ALL);
  const [typeFilter, setTypeFilter] = React.useState(ALL);
  const [subjectFilter, setSubjectFilter] = React.useState(ALL);
  const [addOpen, setAddOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Material | null>(null);
  const [toDelete, setToDelete] = React.useState<Material | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [materialData, classData] = await Promise.all([
        api.get<Material[]>('/api/materials?limit=100'),
        api.get<{ id: string; name: string }[]>('/api/classes').catch(() => []),
      ]);
      setMaterials(Array.isArray(materialData) ? materialData : []);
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

  const subjects = React.useMemo(() => {
    const set = new Set(materials.map((m) => m.subject).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [materials]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return materials.filter((m) => {
      if (q && !`${m.title} ${m.subject} ${m.chapter ?? ''} ${m.topic ?? ''}`.toLowerCase().includes(q)) return false;
      if (typeFilter !== ALL && m.type.toUpperCase() !== typeFilter) return false;
      if (subjectFilter !== ALL && m.subject !== subjectFilter) return false;
      if (classFilter === NO_CLASS && m.classId) return false;
      if (classFilter !== ALL && classFilter !== NO_CLASS && m.classId !== classFilter) return false;
      return true;
    });
  }, [materials, search, typeFilter, subjectFilter, classFilter]);

  function canManage(m: Material) {
    // Teachers may change only what they uploaded; the principal may change anything.
    return isPrincipal || !myId || m.UploadedBy?.id === myId;
  }

  function openMaterial(m: Material) {
    // Open first: a popup opened after an await is blocked by the browser.
    window.open(m.fileUrl, '_blank', 'noopener,noreferrer');
    void api
      .post<{ downloadCount: number }>(`/api/materials/${m.id}/download`)
      .then((res) => {
        if (typeof res?.downloadCount === 'number') {
          setMaterials((prev) =>
            prev.map((x) => (x.id === m.id ? { ...x, downloadCount: res.downloadCount } : x))
          );
        }
      })
      .catch(() => {
        // Counting a download is best effort; the file already opened.
      });
  }

  async function deleteMaterial(m: Material) {
    try {
      await api.delete(`/api/materials/${m.id}`);
      setMaterials((prev) => prev.filter((x) => x.id !== m.id));
      toast.success(`“${m.title}” deleted`);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'delete' }));
      throw err;
    }
  }

  const filtersActive = search.trim() !== '' || classFilter !== ALL || typeFilter !== ALL || subjectFilter !== ALL;

  function clearFilters() {
    setSearch('');
    setClassFilter(ALL);
    setTypeFilter(ALL);
    setSubjectFilter(ALL);
  }

  return (
    <>
      <PageHeader
        title="Study materials"
        description={
          loading
            ? 'Notes, slides and links your classes can open.'
            : `${pluralize(materials.length, 'item')} shared. Uploads up to ${fileSize(MAX_UPLOAD_BYTES)}.`
        }
        actions={
          <Button type="button" onClick={() => setAddOpen(true)}>
            <Plus />
            Add material
          </Button>
        }
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search title, chapter or topic" />
        <Select value={classFilter} onValueChange={setClassFilter}>
          <SelectTrigger className="w-40" aria-label="Filter by class">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All classes</SelectItem>
            <SelectItem value={NO_CLASS}>Whole workspace</SelectItem>
            {classes.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={subjectFilter} onValueChange={setSubjectFilter}>
          <SelectTrigger className="w-36" aria-label="Filter by subject">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All subjects</SelectItem>
            {subjects.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-32" aria-label="Filter by kind">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All kinds</SelectItem>
            {MATERIAL_TYPES.map((t) => (
              <SelectItem key={t.value} value={t.value}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => void load()}
          aria-label="Refresh"
          className="ml-auto"
        >
          <RotateCw className={loading ? 'animate-spin' : undefined} />
        </Button>
      </Toolbar>

      {error && !loading ? (
        <div className="rounded-xl border bg-card">
          <ErrorState error={error} onRetry={() => void load()} />
        </div>
      ) : loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="space-y-3 rounded-xl border bg-card p-4">
              <div className="flex items-start gap-3">
                <Skeleton className="size-9 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
              <Skeleton className="h-5 w-40 rounded-full" />
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-8 w-28" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border bg-card">
          {materials.length === 0 ? (
            <EmptyState
              icon={Upload}
              title="No materials yet"
              description={`Share notes, slides, worksheets or a link. Files are stored privately and opened through a signed-in link, up to ${fileSize(MAX_UPLOAD_BYTES)} each.`}
              action={
                <Button type="button" variant="outline" onClick={() => setAddOpen(true)}>
                  <Plus />
                  Add material
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={FolderOpen}
              title="Nothing matches"
              description="Try another search, or widen the filters."
              action={
                filtersActive ? (
                  <Button type="button" variant="ghost" onClick={clearFilters}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((m) => (
            <MaterialCard
              key={m.id}
              material={m}
              canManage={canManage(m)}
              onOpen={() => openMaterial(m)}
              onEdit={() => setEditing(m)}
              onDelete={() => setToDelete(m)}
            />
          ))}
        </div>
      )}

      <MaterialDialog open={addOpen} onOpenChange={setAddOpen} classes={classes} onSaved={() => void load()} />

      <MaterialDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        classes={classes}
        material={editing}
        onSaved={(saved) =>
          saved
            ? setMaterials((prev) => prev.map((m) => (m.id === saved.id ? { ...m, ...saved } : m)))
            : void load()
        }
      />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={`Delete “${toDelete?.title}”?`}
        description={
          toDelete?.type.toUpperCase() === 'LINK'
            ? 'Students will no longer see this link.'
            : 'The uploaded file is removed from storage as well. This cannot be undone.'
        }
        confirmLabel="Delete material"
        destructive
        onConfirm={async () => {
          if (toDelete) await deleteMaterial(toDelete);
        }}
      />
    </>
  );
}
