'use client';

import * as React from 'react';
import { Check, Paperclip, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage, serverErrorMessage } from '@/lib/error-handler';
import { fileSize } from '@/lib/format';
import {
  MATERIAL_TYPES,
  MAX_UPLOAD_BYTES,
  VISIBILITIES,
  materialType,
  type ClassLite,
  type Material,
  type UploadedFile,
} from './types';

const NO_CLASS = '__none__';

/**
 * Adds a study material, or edits the details of one. A file is uploaded to
 * `POST /api/uploads` first (magic-byte checked server side) and the material
 * then references the returned file id; `LINK` materials carry a web address
 * instead. Editing covers only the fields `PATCH /api/materials/:id` accepts.
 */
export function MaterialDialog({
  open,
  onOpenChange,
  classes,
  material,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classes: ClassLite[];
  /** Present for edit, absent for upload. */
  material?: Material | null;
  onSaved: (saved: Material | null) => void;
}) {
  const editing = Boolean(material);

  const [type, setType] = React.useState('NOTES');
  const [title, setTitle] = React.useState('');
  const [subject, setSubject] = React.useState('');
  const [chapter, setChapter] = React.useState('');
  const [topic, setTopic] = React.useState('');
  const [classId, setClassId] = React.useState(NO_CLASS);
  const [visibility, setVisibility] = React.useState('published');
  const [scheduledAt, setScheduledAt] = React.useState('');
  const [linkUrl, setLinkUrl] = React.useState('');
  const [file, setFile] = React.useState<UploadedFile | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const fileInput = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open) return;
    setType(material?.type ?? 'NOTES');
    setTitle(material?.title ?? '');
    setSubject(material?.subject ?? '');
    setChapter(material?.chapter ?? '');
    setTopic(material?.topic ?? '');
    setClassId(material?.classId ?? NO_CLASS);
    setVisibility(material?.visibility ?? 'published');
    setScheduledAt('');
    setLinkUrl(material && material.type === 'LINK' ? material.fileUrl : '');
    setFile(null);
    if (fileInput.current) fileInput.current.value = '';
  }, [open, material]);

  const selected = materialType(type);
  const isLink = type === 'LINK';

  async function onPickFile(picked: File | null) {
    if (!picked) return;
    if (picked.size > MAX_UPLOAD_BYTES) {
      toast.error(`${picked.name} is ${fileSize(picked.size)}. The limit is ${fileSize(MAX_UPLOAD_BYTES)}.`);
      if (fileInput.current) fileInput.current.value = '';
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.append('file', picked);
      body.append('materialType', type);
      const uploaded = await api.post<UploadedFile>('/api/uploads', body);
      setFile(uploaded);
      if (!title.trim()) setTitle(uploaded.originalName.replace(/\.[^.]+$/, ''));
      toast.success('File uploaded');
    } catch (err) {
      toast.error(serverErrorMessage(err, 'create'));
      if (fileInput.current) fileInput.current.value = '';
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (editing && material) {
      setSubmitting(true);
      try {
        const saved = await api.patch<Material>(`/api/materials/${material.id}`, {
          title: title.trim(),
          subject: subject.trim(),
          chapter: chapter.trim() || null,
          topic: topic.trim() || null,
          visibility,
          ...(visibility === 'scheduled' && scheduledAt
            ? { scheduledAt: new Date(scheduledAt).toISOString() }
            : {}),
        });
        toast.success('Material updated');
        onSaved(saved ?? null);
        onOpenChange(false);
      } catch (err) {
        toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (isLink && !linkUrl.trim()) {
      toast.error('Add the web address students should open.');
      return;
    }
    if (!isLink && !file) {
      toast.error('Choose a file to upload first.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post<Material>('/api/materials', {
        title: title.trim(),
        type,
        ...(isLink ? { fileUrl: linkUrl.trim() } : { fileId: file!.id }),
        subject: subject.trim(),
        chapter: chapter.trim() || undefined,
        topic: topic.trim() || undefined,
        classId: classId === NO_CLASS ? undefined : classId,
        visibility,
        ...(visibility === 'scheduled' && scheduledAt
          ? { scheduledAt: new Date(scheduledAt).toISOString() }
          : {}),
      });
      toast.success(visibility === 'published' ? 'Material published' : 'Material saved');
      onSaved(null);
      onOpenChange(false);
    } catch (err) {
      toast.error(serverErrorMessage(err, 'create'));
    } finally {
      setSubmitting(false);
    }
  }

  const busy = submitting || uploading;

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={onSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit material' : 'Add study material'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'The file itself cannot be swapped. Delete the material and add it again to replace the file.'
                : 'Files are stored privately and opened through a signed-in link, never a public URL.'}
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="gap-4">
            {!editing && (
              <Field>
                <FieldLabel htmlFor="material-type">Kind</FieldLabel>
                <Select
                  value={type}
                  onValueChange={(v) => {
                    setType(v);
                    setFile(null);
                    if (fileInput.current) fileInput.current.value = '';
                  }}
                >
                  <SelectTrigger id="material-type" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MATERIAL_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {isLink && <FieldDescription>Nothing to upload: students open the address itself.</FieldDescription>}
              </Field>
            )}

            {!editing &&
              (isLink ? (
                <Field>
                  <FieldLabel htmlFor="material-link">Web address</FieldLabel>
                  <Input
                    id="material-link"
                    type="url"
                    required
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://"
                  />
                  <FieldDescription>Must start with http:// or https://.</FieldDescription>
                </Field>
              ) : (
                <Field>
                  <FieldLabel htmlFor="material-file">File</FieldLabel>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => fileInput.current?.click()}
                      disabled={uploading}
                    >
                      {uploading ? <Spinner /> : <Upload />}
                      {uploading ? 'Uploading' : file ? 'Choose another file' : 'Choose file'}
                    </Button>
                    {file && (
                      <span className="flex min-w-0 items-center gap-1.5 text-sm text-success">
                        <Check className="size-4 shrink-0" />
                        <span className="truncate">{file.originalName}</span>
                      </span>
                    )}
                  </div>
                  <input
                    ref={fileInput}
                    id="material-file"
                    type="file"
                    className="sr-only"
                    accept={selected?.accept || undefined}
                    onChange={(e) => void onPickFile(e.target.files?.[0] ?? null)}
                  />
                  <FieldDescription>
                    {file
                      ? `${fileSize(file.sizeBytes)} · ${file.mimeType}`
                      : `${selected?.formats}. Up to ${fileSize(MAX_UPLOAD_BYTES)}, one file.`}
                  </FieldDescription>
                </Field>
              ))}

            <Field>
              <FieldLabel htmlFor="material-title">Title</FieldLabel>
              <Input
                id="material-title"
                required
                maxLength={300}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Laws of motion — revision notes"
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="material-subject">Subject</FieldLabel>
                <Input
                  id="material-subject"
                  required
                  maxLength={200}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Physics"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="material-chapter">Chapter (optional)</FieldLabel>
                <Input
                  id="material-chapter"
                  maxLength={200}
                  value={chapter}
                  onChange={(e) => setChapter(e.target.value)}
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="material-topic">Topic (optional)</FieldLabel>
                <Input id="material-topic" maxLength={200} value={topic} onChange={(e) => setTopic(e.target.value)} />
              </Field>
              {!editing && (
                <Field>
                  <FieldLabel htmlFor="material-class">Class</FieldLabel>
                  <Select value={classId} onValueChange={setClassId}>
                    <SelectTrigger id="material-class" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_CLASS}>Whole workspace</SelectItem>
                      {classes.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            </div>

            <Field>
              <FieldLabel htmlFor="material-visibility">Visibility</FieldLabel>
              <Select value={visibility} onValueChange={setVisibility}>
                <SelectTrigger id="material-visibility" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VISIBILITIES.map((v) => (
                    <SelectItem key={v.value} value={v.value}>
                      {v.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>{VISIBILITIES.find((v) => v.value === visibility)?.description}</FieldDescription>
            </Field>

            {visibility === 'scheduled' && (
              <Field>
                <FieldLabel htmlFor="material-scheduled">Show from</FieldLabel>
                <Input
                  id="material-scheduled"
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                />
              </Field>
            )}
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {submitting ? <Spinner /> : <Paperclip />}
              {editing ? 'Save changes' : 'Add material'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
