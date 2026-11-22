'use client';

import * as React from 'react';
import { Paperclip, Send, X } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import type { StudentAssignment, StudentAttachment } from '@/components/student/assignments/types';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { serverErrorMessage } from '@/lib/error-handler';
import { fileSize, formatDateTime, formatNumber } from '@/lib/format';

/** `textSubmission` is capped at 20,000 characters by the submit schema. */
const MAX_CHARS = 20_000;
/** The backend refuses anything larger, and says so; this stops the trip. */
const MAX_FILE_BYTES = 25 * 1024 * 1024;
/** `uploadedFiles` is capped at 10 ids by the submit schema. */
const MAX_FILES = 10;

/**
 * The upload endpoint takes a declared type and checks the real bytes against it, so the
 * extension only picks which family to declare — a mismatch is still refused server-side.
 */
const TYPE_BY_EXTENSION: Record<string, string> = {
  pdf: 'PDF',
  doc: 'DOC',
  docx: 'DOC',
  txt: 'NOTES',
  md: 'NOTES',
  rtf: 'DOC',
  ppt: 'PPT',
  pptx: 'PPT',
  xls: 'EXCEL',
  xlsx: 'EXCEL',
  csv: 'EXCEL',
  png: 'IMAGE',
  jpg: 'IMAGE',
  jpeg: 'IMAGE',
  gif: 'IMAGE',
  webp: 'IMAGE',
  zip: 'ZIP',
};

const ACCEPT = Object.keys(TYPE_BY_EXTENSION)
  .map((ext) => `.${ext}`)
  .join(',');

function declaredTypeFor(filename: string): string | null {
  const ext = filename.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  return ext ? (TYPE_BY_EXTENSION[ext] ?? null) : null;
}

/**
 * Writes an answer and hands it in, or revises one already handed in.
 *
 * Files are uploaded as they are picked, not when the form is sent: `POST /api/uploads`
 * (with `purpose=submission`) verifies the bytes and returns an id, and only those ids
 * are submitted. That is the only thing the submit endpoint accepts — it checks each id
 * belongs to this workspace and was uploaded by this same student — so a file is either
 * stored and openable or it never becomes part of the submission.
 */
export function SubmissionForm({
  assignment,
  mode,
  onDone,
  onCancel,
}: {
  assignment: StudentAssignment;
  mode: 'create' | 'revise';
  /** Called after the server accepts the submission, to reload the screen. */
  onDone: () => void;
  onCancel?: () => void;
}) {
  const submission = assignment.submission;
  const [text, setText] = React.useState(() => submission?.textSubmission ?? '');
  const [files, setFiles] = React.useState<StudentAttachment[]>(() => submission?.attachments ?? []);
  const [uploading, setUploading] = React.useState(0);
  const [invalid, setInvalid] = React.useState<string | null>(null);
  const [confirming, setConfirming] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const pickerRef = React.useRef<HTMLInputElement>(null);

  const trimmed = text.trim();
  const tooLong = text.length > MAX_CHARS;
  const canAddMore = files.length + uploading < MAX_FILES;

  async function uploadOne(file: File) {
    const declaredType = declaredTypeFor(file.name);
    if (!declaredType) {
      toast.error(`${file.name} is not a file type you can hand in.`);
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error(`${file.name} is larger than ${fileSize(MAX_FILE_BYTES)}.`);
      return;
    }

    setUploading((n) => n + 1);
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('materialType', declaredType);
      body.append('purpose', 'submission');

      // Sent with fetch rather than the JSON helper so the multipart boundary survives.
      const res = await fetch('/api/uploads', { method: 'POST', body, credentials: 'same-origin' });
      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload?.data?.id) {
        toast.error(payload?.message || `${file.name} could not be attached.`);
        return;
      }
      setFiles((current) =>
        current.length >= MAX_FILES ? current : [...current, { id: payload.data.id, name: file.name }]
      );
      setInvalid(null);
    } catch {
      toast.error(`${file.name} could not be attached. Check your connection and try again.`);
    } finally {
      setUploading((n) => n - 1);
    }
  }

  async function onPick(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = [...(event.target.files ?? [])];
    // Reset first so picking the same file again still fires a change event.
    event.target.value = '';
    const room = MAX_FILES - files.length - uploading;
    if (picked.length > room) {
      toast.error(`You can attach ${MAX_FILES} files at most.`);
    }
    for (const file of picked.slice(0, Math.max(0, room))) {
      await uploadOne(file);
    }
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uploading > 0) {
      setInvalid('Wait for your files to finish attaching.');
      return;
    }
    if (trimmed === '' && files.length === 0) {
      setInvalid('Write your answer or attach a file before you hand it in.');
      return;
    }
    if (tooLong) {
      setInvalid(`Shorten this to ${formatNumber(MAX_CHARS)} characters or fewer.`);
      return;
    }
    setInvalid(null);
    setConfirming(true);
  }

  async function send() {
    setBusy(true);
    try {
      const uploadedFiles = files.map((f) => f.id);
      if (mode === 'revise' && submission) {
        await api.put(`/api/student/submissions/${submission.id}`, {
          textSubmission: trimmed,
          uploadedFiles,
        });
        toast.success('Your submission was updated');
      } else {
        await api.post('/api/student/submissions', {
          assignmentId: assignment.id,
          textSubmission: trimmed,
          uploadedFiles,
        });
        toast.success('Handed in');
      }
      onDone();
    } catch (err) {
      toast.error(serverErrorMessage(err, mode === 'revise' ? 'update' : 'submit'));
      throw err;
    } finally {
      setBusy(false);
    }
  }

  const fieldId = `submission-text-${assignment.id}`;

  return (
    <>
      <form onSubmit={onSubmit} noValidate>
        <Field data-invalid={invalid ? true : undefined}>
          <FieldLabel htmlFor={fieldId}>Your answer</FieldLabel>
          <Textarea
            id={fieldId}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (invalid) setInvalid(null);
            }}
            rows={8}
            aria-invalid={invalid ? true : undefined}
            aria-describedby={`${fieldId}-help`}
            placeholder="Type or paste your work here."
            className="min-h-40"
          />
          <FieldDescription id={`${fieldId}-help`}>
            {`Up to ${formatNumber(MAX_CHARS)} characters. You can change this until ${formatDateTime(assignment.dueDate)}; after that it is locked.`}
          </FieldDescription>
          {invalid && <FieldError>{invalid}</FieldError>}
        </Field>

        <Field className="mt-5">
          <FieldLabel htmlFor={`submission-files-${assignment.id}`}>Files</FieldLabel>
          <input
            ref={pickerRef}
            id={`submission-files-${assignment.id}`}
            type="file"
            multiple
            accept={ACCEPT}
            onChange={onPick}
            className="sr-only"
          />

          {files.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {files.map((file) => (
                <li
                  key={file.id}
                  className="flex items-center gap-2 rounded-md bg-muted/40 py-1.5 pl-2.5 pr-1.5 ring-1 ring-foreground/10"
                >
                  <Paperclip className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <a
                    href={
                      submission && submission.uploadedFiles.includes(file.id)
                        ? `/api/submissions/${submission.id}/files/${file.id}`
                        : undefined
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 flex-1 truncate text-sm hover:underline aria-disabled:pointer-events-none aria-disabled:no-underline"
                    aria-disabled={submission && submission.uploadedFiles.includes(file.id) ? undefined : true}
                  >
                    {file.name}
                  </a>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7 shrink-0"
                    onClick={() => setFiles((current) => current.filter((f) => f.id !== file.id))}
                    disabled={busy}
                    aria-label={`Remove ${file.name}`}
                  >
                    <X className="size-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-9"
              onClick={() => pickerRef.current?.click()}
              disabled={busy || !canAddMore}
            >
              {uploading > 0 ? <Spinner /> : <Paperclip />}
              {uploading > 0 ? 'Attaching…' : files.length > 0 ? 'Add another' : 'Attach a file'}
            </Button>
            {uploading > 0 && (
              <span className="text-xs text-muted-foreground" aria-live="polite">
                {`Attaching ${formatNumber(uploading)} file${uploading === 1 ? '' : 's'}…`}
              </span>
            )}
          </div>

          <FieldDescription>
            {canAddMore
              ? `Documents and images up to ${fileSize(MAX_FILE_BYTES)} each, ${MAX_FILES} files at most. A file you attach here is only saved when you hand in.`
              : `That is the most you can attach (${MAX_FILES}). Remove one to add another.`}
          </FieldDescription>
        </Field>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={busy || uploading > 0} className="h-10">
            {busy ? <Spinner /> : <Send />}
            {mode === 'revise' ? 'Save changes' : 'Hand in'}
          </Button>
          {onCancel && (
            <Button type="button" variant="ghost" onClick={onCancel} disabled={busy} className="h-10">
              Cancel
            </Button>
          )}
          <span className="ml-auto text-xs text-muted-foreground tabular">
            {formatNumber(text.length)} / {formatNumber(MAX_CHARS)}
          </span>
        </div>
      </form>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={mode === 'revise' ? 'Save this version?' : 'Hand this in?'}
        description={
          mode === 'revise'
            ? `This replaces what you handed in. You can keep changing it until ${formatDateTime(assignment.dueDate)}.`
            : `Your teacher will be able to read it straight away. You can change it until ${formatDateTime(assignment.dueDate)}, and not after.`
        }
        confirmLabel={mode === 'revise' ? 'Save changes' : 'Hand in'}
        onConfirm={send}
      />
    </>
  );
}
