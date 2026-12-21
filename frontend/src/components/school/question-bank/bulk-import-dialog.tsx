'use client';

import * as React from 'react';
import { Check, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { QUESTION_TYPES, questionTypeLabel } from '@/components/school/question-bank/question-model';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { pluralize } from '@/lib/format';

const SAMPLE = `[
  {
    "type": "mcq",
    "difficulty": "medium",
    "subject": "Mathematics",
    "chapter": "Algebra",
    "questionText": "What is the value of x in 2x + 6 = 14?",
    "options": ["2", "4", "6", "8"],
    "correctAnswer": "4",
    "tags": ["equations"],
    "explanation": "Subtract 6, then divide by 2."
  },
  {
    "type": "short_answer",
    "subject": "Mathematics",
    "questionText": "Define a prime number."
  }
]`;

const VALID_TYPES = new Set(QUESTION_TYPES.map((t) => t.value));

type ParsedRow = {
  index: number;
  raw: Record<string, unknown>;
  type: string;
  subject: string;
  questionText: string;
  /** Set when this row cannot be imported. */
  problem: string | null;
};

type ImportResponse = { importedCount: number; rejected: { index: number; reason: string }[] };

function parseInput(text: string): { rows: ParsedRow[]; error: string | null } {
  const trimmed = text.trim();
  if (!trimmed) return { rows: [], error: null };
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { rows: [], error: 'This isn’t valid JSON. Check for a missing comma, quote or bracket.' };
  }
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { questions?: unknown }).questions)
      ? ((parsed as { questions: unknown[] }).questions)
      : null;
  if (!list) return { rows: [], error: 'Paste a list of questions: a JSON array, or an object with a "questions" array.' };
  if (list.length === 0) return { rows: [], error: 'The list is empty.' };
  if (list.length > 500) return { rows: [], error: 'Import at most 500 questions at a time.' };

  const rows = list.map((item, index) => {
    const raw = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const type = typeof raw.type === 'string' ? raw.type : '';
    const subject = typeof raw.subject === 'string' ? raw.subject : '';
    const questionText = typeof raw.questionText === 'string' ? raw.questionText : '';
    let problem: string | null = null;
    if (!type) problem = 'No type';
    else if (!VALID_TYPES.has(type)) problem = `Unknown type “${type}”`;
    else if (!subject) problem = 'No subject';
    else if (!questionText) problem = 'No question text';
    else if (raw.options !== undefined && !Array.isArray(raw.options)) problem = 'Options must be a list';
    return { index, raw, type, subject, questionText, problem };
  });
  return { rows, error: null };
}

/**
 * Imports questions from a JSON list. The API validates every row again and
 * returns the rows it refused, which are shown here against the same numbers.
 */
export function BulkImportDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}) {
  const [text, setText] = React.useState('');
  const [importing, setImporting] = React.useState(false);
  const [result, setResult] = React.useState<{ total: number; imported: number; rejected: { index: number; reason: string }[] } | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const { rows, error } = React.useMemo(() => parseInput(text), [text]);
  const readyCount = rows.filter((r) => !r.problem).length;

  function close(next: boolean) {
    if (importing) return;
    onOpenChange(next);
    if (!next) {
      window.setTimeout(() => {
        setText('');
        setResult(null);
      }, 200);
    }
  }

  async function readFile(file: File | undefined) {
    if (!file) return;
    try {
      setText(await file.text());
    } catch {
      toast.error('That file could not be read. Open it and paste the contents instead.');
    }
  }

  async function runImport() {
    setImporting(true);
    try {
      const payload = { questions: rows.map((r) => r.raw) };
      const res = await api.post<ImportResponse>('/api/questions/bulk-import', payload);
      const rejected = Array.isArray(res?.rejected) ? res.rejected : [];
      setResult({ total: rows.length, imported: res?.importedCount ?? 0, rejected });
      if ((res?.importedCount ?? 0) > 0) {
        toast.success(`${pluralize(res.importedCount, 'question')} imported`);
        onImported();
      }
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'create' }));
    } finally {
      setImporting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-2xl">
        {result ? (
          <>
            <DialogHeader>
              <DialogTitle>
                {result.imported} of {result.total} imported
              </DialogTitle>
              <DialogDescription>
                {result.rejected.length === 0
                  ? 'Every question in the file was added to the bank.'
                  : `${pluralize(result.rejected.length, 'question')} could not be added. Fix them and import again.`}
              </DialogDescription>
            </DialogHeader>
            {result.rejected.length > 0 && (
              <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border text-sm">
                {result.rejected.map((r) => (
                  <li key={r.index} className="flex items-start gap-3 px-3 py-2">
                    <span className="tabular text-muted-foreground">#{r.index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{rows[r.index]?.questionText || 'Question'}</span>
                      <span className="block text-xs text-destructive">{r.reason}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <DialogFooter>
              <Button onClick={() => close(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Import questions</DialogTitle>
              <DialogDescription>
                Paste a JSON list of questions, or open a .json file. Imported questions go straight into the bank.
              </DialogDescription>
            </DialogHeader>

            <div className="max-h-[55vh] space-y-4 overflow-y-auto">
              <div className={rows.length > 0 ? 'hidden' : 'space-y-2'}>
                <p className="text-sm font-medium">Expected format</p>
                <pre className="max-h-44 overflow-auto rounded-lg border bg-muted/30 p-3 font-mono text-xs leading-relaxed text-muted-foreground">
                  {SAMPLE}
                </pre>
                <p className="text-xs text-muted-foreground">
                  Required on every row: <span className="font-mono">type</span>, <span className="font-mono">subject</span>,{' '}
                  <span className="font-mono">questionText</span>. Optional:{' '}
                  <span className="font-mono">difficulty</span> (easy, medium, hard, expert — medium if left out),{' '}
                  <span className="font-mono">chapter</span>, <span className="font-mono">topic</span>,{' '}
                  <span className="font-mono">tags</span>, <span className="font-mono">options</span>,{' '}
                  <span className="font-mono">correctAnswer</span>, <span className="font-mono">explanation</span>.
                </p>
              </div>

              <Field>
                <FieldLabel htmlFor="import-json">Questions</FieldLabel>
                <Textarea
                  id="import-json"
                  rows={6}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Paste the JSON list here"
                  className="max-h-40 font-mono text-xs"
                />
                <FieldDescription>Up to 500 questions in one import.</FieldDescription>
              </Field>

              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}

              {rows.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">
                    Preview — {readyCount} of {rows.length} ready
                  </p>
                  <div className="max-h-56 overflow-auto rounded-lg border">
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead className="w-10 pl-3">#</TableHead>
                          <TableHead>Question</TableHead>
                          <TableHead className="hidden sm:table-cell">Type</TableHead>
                          <TableHead className="pr-3">Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {rows.map((r) => (
                          <TableRow key={r.index}>
                            <TableCell className="pl-3 tabular text-muted-foreground">{r.index + 1}</TableCell>
                            <TableCell className="max-w-[18rem]">
                              <span className="block truncate">{r.questionText || '—'}</span>
                              <span className="block truncate text-xs text-muted-foreground">{r.subject || 'No subject'}</span>
                            </TableCell>
                            <TableCell className="hidden sm:table-cell text-muted-foreground">
                              {r.type ? questionTypeLabel(r.type) : '—'}
                            </TableCell>
                            <TableCell className="pr-3">
                              {r.problem ? (
                                <span className="text-xs text-destructive">{r.problem}</span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs text-success">
                                  <Check className="size-3.5" />
                                  Ready
                                </span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </div>

            <DialogFooter className="sm:justify-between">
              <div>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  onChange={(e) => {
                    void readFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={importing}>
                  <Upload />
                  Open .json file
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="ghost" onClick={() => close(false)} disabled={importing}>
                  Cancel
                </Button>
                <Button type="button" onClick={() => void runImport()} disabled={importing || readyCount === 0}>
                  {importing && <Spinner />}
                  Import {readyCount > 0 ? pluralize(readyCount, 'question') : 'questions'}
                </Button>
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
