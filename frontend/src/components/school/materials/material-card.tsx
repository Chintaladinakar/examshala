'use client';

import * as React from 'react';
import { Download, ExternalLink, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatDate, formatNumber } from '@/lib/format';
import { iconForType, labelForType, type Material } from './types';

const VISIBILITY_TONE: Record<string, 'success' | 'neutral' | 'warning' | 'danger'> = {
  published: 'success',
  draft: 'neutral',
  scheduled: 'warning',
  hidden: 'danger',
};

/** One material in the grid: what it is, who it is for, and how to open it. */
export function MaterialCard({
  material,
  canManage,
  onOpen,
  onEdit,
  onDelete,
}: {
  material: Material;
  canManage: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const isLink = material.type.toUpperCase() === 'LINK';
  const place = [material.chapter, material.topic].filter(Boolean).join(' · ');

  return (
    // min-w-0 lets the card shrink to its grid track; without it a long
    // unbroken title or filename widens the column past the viewport.
    <article className="flex min-w-0 flex-col rounded-xl border bg-card p-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
        >
          {React.createElement(iconForType(material.type), { className: 'size-4' })}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-medium" title={material.title}>
            {material.title}
          </h3>
          <p className="truncate text-xs text-muted-foreground">
            {material.subject}
            {place ? ` · ${place}` : ''}
          </p>
        </div>
        {canManage && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${material.title}`}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil />
                Edit details
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                <Trash2 />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <StatusBadge tone={VISIBILITY_TONE[material.visibility] ?? 'neutral'}>
          {material.visibility === 'published'
            ? 'Published'
            : material.visibility === 'draft'
              ? 'Draft'
              : material.visibility === 'scheduled'
                ? 'Scheduled'
                : 'Hidden'}
        </StatusBadge>
        <StatusBadge tone="neutral" dot={false}>
          {labelForType(material.type)}
        </StatusBadge>
        <StatusBadge tone="neutral" dot={false}>
          {material.Class?.name ?? 'Whole workspace'}
        </StatusBadge>
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        {material.UploadedBy?.name ? `${material.UploadedBy.name} · ` : ''}
        {formatDate(material.uploadDate)} · {formatNumber(material.viewCount)} views ·{' '}
        {formatNumber(material.downloadCount)} downloads
      </p>

      <div aria-hidden="true" className="min-h-4 flex-1" />

      <div className="flex items-center justify-end border-t pt-3">
        <Button type="button" variant="outline" size="sm" onClick={onOpen}>
          {isLink ? <ExternalLink /> : <Download />}
          {isLink ? 'Open link' : 'Open file'}
        </Button>
      </div>
    </article>
  );
}
