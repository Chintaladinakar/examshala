'use client';

import * as React from 'react';
import { Download, ExternalLink, FolderOpen, RotateCw, ShieldAlert } from 'lucide-react';
import { Panel } from '@/components/app/panel';
import { EmptyState, ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { MaterialsSkeleton } from '@/components/student/materials/materials-skeleton';
import {
  iconForType,
  isLink,
  isVisibleToStudent,
  labelForType,
  MATERIAL_TYPES,
  type StudentMaterial,
} from '@/components/student/materials/types';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useResource } from '@/hooks/use-resource';
import { api } from '@/lib/api';
import { AppError } from '@/lib/error-handler';
import { fileSize, formatDate, formatNumber } from '@/lib/format';

const ALL = '__all__';

export function MaterialsList() {
  const { data, error, loading, reload, refreshing, setData } = useResource<StudentMaterial[]>(
    '/api/materials?limit=100'
  );

  const [search, setSearch] = React.useState('');
  const [subject, setSubject] = React.useState(ALL);
  const [type, setType] = React.useState(ALL);

  const materials = React.useMemo(
    () => (Array.isArray(data) ? data.filter(isVisibleToStudent) : []),
    [data]
  );

  const subjects = React.useMemo(() => {
    const set = new Set(materials.map((m) => m.subject).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [materials]);

  const types = React.useMemo(() => {
    const present = new Set(materials.map((m) => m.type.toUpperCase()));
    return MATERIAL_TYPES.filter((t) => present.has(t.value));
  }, [materials]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return materials.filter((m) => {
      if (subject !== ALL && m.subject !== subject) return false;
      if (type !== ALL && m.type.toUpperCase() !== type) return false;
      if (q && !`${m.title} ${m.subject} ${m.chapter ?? ''} ${m.topic ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [materials, search, subject, type]);

  /** Grouped by subject, newest first inside each group. */
  const groups = React.useMemo(() => {
    const map = new Map<string, StudentMaterial[]>();
    for (const m of filtered) {
      const key = m.subject || 'Other';
      const list = map.get(key);
      if (list) list.push(m);
      else map.set(key, [m]);
    }
    return Array.from(map.entries())
      .map(([name, items]) => ({
        name,
        items: [...items].sort((a, b) => new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime()),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [filtered]);

  function open(material: StudentMaterial) {
    // Open first: a popup opened after an await is blocked by the browser.
    window.open(material.fileUrl, '_blank', 'noopener,noreferrer');
    void api
      .post<{ downloadCount: number }>(`/api/materials/${material.id}/download`)
      .then((res) => {
        if (typeof res?.downloadCount === 'number') {
          setData((prev) =>
            Array.isArray(prev)
              ? prev.map((m) => (m.id === material.id ? { ...m, downloadCount: res.downloadCount } : m))
              : prev
          );
        }
      })
      .catch(() => {
        // Counting a download is best effort; the file already opened.
      });
  }

  if (loading) return <MaterialsSkeleton />;

  if (error) {
    const status = error instanceof AppError ? error.status : undefined;
    if (status === 401 || status === 403) {
      return (
        <EmptyState
          bordered
          icon={ShieldAlert}
          title="You can’t read study materials"
          description="Your account does not have access to the material your school publishes. Ask your teacher or principal to check your role."
        />
      );
    }
    return (
      <Panel>
        <ErrorState error={error} title="Study materials didn’t load" onRetry={() => void reload()} />
      </Panel>
    );
  }

  if (materials.length === 0) {
    return (
      <EmptyState
        bordered
        icon={FolderOpen}
        title="No study materials yet"
        description="Notes, slides, worksheets and links your teachers publish appear here, grouped by subject and ready to download."
        action={
          <Button type="button" variant="outline" onClick={() => void reload()}>
            <RotateCw />
            Check again
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Toolbar>
          <SearchInput value={search} onChange={setSearch} placeholder="Search by title, chapter or topic" />
          {subjects.length > 0 && (
            <Select value={subject} onValueChange={setSubject}>
              <SelectTrigger className="w-40" aria-label="Filter by subject">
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
          )}
          {types.length > 1 && (
            <Select value={type} onValueChange={setType}>
              <SelectTrigger className="w-36" aria-label="Filter by kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All kinds</SelectItem>
                {types.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => void reload()}
            aria-label="Refresh study materials"
            className="ml-auto"
          >
            <RotateCw className={refreshing ? 'animate-spin' : undefined} />
          </Button>
        </Toolbar>

        {filtered.length === 0 ? (
          <EmptyState
            bordered
            icon={FolderOpen}
            title="Nothing matches"
            description="Try another word, or clear the filters to see everything your teachers have published."
            action={
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setSearch('');
                  setSubject(ALL);
                  setType(ALL);
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <div className="space-y-6">
            {groups.map((group) => (
              <Panel
                key={group.name}
                title={group.name}
                description={`${formatNumber(group.items.length)} ${group.items.length === 1 ? 'item' : 'items'}`}
                flush
              >
                <ul className="divide-y">
                  {group.items.map((material) => (
                    <li key={material.id}>
                      <MaterialRow material={material} onOpen={() => open(material)} />
                    </li>
                  ))}
                </ul>
              </Panel>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function MaterialRow({ material, onOpen }: { material: StudentMaterial; onOpen: () => void }) {
  const link = isLink(material);
  const place = [material.chapter, material.topic].filter(Boolean).join(' · ');
  const stored = material.UploadedFile;

  const facts = [
    link ? 'External link' : stored ? fileSize(stored.sizeBytes) : null,
    formatDate(material.uploadDate),
    material.UploadedBy?.name ?? null,
  ].filter(Boolean) as string[];

  return (
    <div className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:px-5">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
        >
          {React.createElement(iconForType(material.type), { className: 'size-4' })}
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 truncate text-sm font-medium" title={material.title}>
              {material.title}
            </p>
            <StatusBadge tone="neutral" dot={false}>
              {labelForType(material.type)}
            </StatusBadge>
          </div>
          {place && <p className="truncate text-xs text-muted-foreground">{place}</p>}
          <p className="truncate text-xs text-muted-foreground">{facts.join(' · ')}</p>
        </div>
      </div>

      <Button type="button" variant="outline" onClick={onOpen} className="h-9 w-full shrink-0 md:w-auto">
        {link ? <ExternalLink /> : <Download />}
        {link ? 'Open link' : 'Download'}
      </Button>
    </div>
  );
}
