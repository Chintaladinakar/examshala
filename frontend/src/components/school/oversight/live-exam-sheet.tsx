'use client';

import * as React from 'react';
import { AlertTriangle, UserX } from 'lucide-react';
import {
  attemptStatusLabel,
  isOpenAttempt,
  type LiveExam,
} from '@/components/school/oversight/oversight-model';
import { Meter } from '@/components/app/meter';
import { DetailList } from '@/components/app/panel';
import { EmptyState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { examTypeLabel, scheduleLabel } from '@/components/school/exams/exam-model';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatClock, formatDuration, formatNumber, formatPercent, formatScore, formatTime, pluralize } from '@/lib/format';

/**
 * Every attempt on one exam: who is still writing and how long they have left,
 * who has handed in, and where the exam window recorded a violation.
 *
 * Students who have not opened the exam have no attempt row, so they are
 * reported as a count rather than invented rows.
 */
export function LiveExamSheet({
  exam,
  onOpenChange,
}: {
  exam: LiveExam | null;
  onOpenChange: (open: boolean) => void;
}) {
  const open = exam !== null;
  const attempts = exam?.attempts ?? [];
  const columns = 5;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-2xl!">
        <SheetHeader className="border-b p-4 pr-12 md:p-5 md:pr-12">
          <SheetTitle className="pr-2">{exam?.title ?? 'Exam'}</SheetTitle>
          <SheetDescription>
            {exam
              ? [exam.className, examTypeLabel(exam.examType), exam.subject, formatDuration(exam.durationMinutes)]
                  .filter(Boolean)
                  .join(' · ')
              : null}
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 md:p-5">
          {exam && (
            <>
              <DetailList
                items={[
                  { label: 'Schedule', value: scheduleLabel(exam) },
                  { label: 'Set by', value: exam.createdByName ?? '—' },
                  {
                    label: 'Class',
                    value: `${exam.className ?? 'Unassigned'} · ${pluralize(exam.enrolled, 'student')}`,
                  },
                  {
                    label: 'Progress',
                    value: (
                      <div className="space-y-1.5">
                        <Meter
                          value={exam.submitted}
                          max={exam.enrolled || attempts.length || 1}
                          label={`${exam.submitted} of ${exam.enrolled} submitted`}
                        />
                        <span className="text-xs text-muted-foreground tabular">
                          {formatNumber(exam.submitted)} submitted · {formatNumber(exam.inProgress)} writing ·{' '}
                          {formatNumber(exam.notStarted)} not started
                        </span>
                      </div>
                    ),
                  },
                  {
                    label: 'Violations',
                    value:
                      exam.violations === 0 ? (
                        <span className="text-muted-foreground">None recorded</span>
                      ) : (
                        <span className="text-warning tabular">
                          {pluralize(exam.violations, 'violation')} across {pluralize(exam.flagged, 'student')}
                        </span>
                      ),
                  },
                  {
                    label: 'Questions',
                    value: pluralize(exam.questionCount, 'question'),
                  },
                ]}
              />

              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="pl-0">Student</TableHead>
                      <TableHead>State</TableHead>
                      <TableHead className="hidden sm:table-cell">Time</TableHead>
                      <TableHead className="text-right">Violations</TableHead>
                      <TableHead className="pr-0 text-right">Score</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attempts.length === 0 ? (
                      <TableRow className="hover:bg-transparent">
                        <TableCell colSpan={columns} className="px-0">
                          <EmptyState
                            icon={UserX}
                            title="Nobody has opened this exam yet"
                            description={
                              exam.phase === 'scheduled'
                                ? `It opens ${formatTime(exam.scheduledStart)}. Attempts appear here as students start.`
                                : 'Attempts appear here the moment a student starts, with their time left and any violations.'
                            }
                          />
                        </TableCell>
                      </TableRow>
                    ) : (
                      attempts.map((attempt) => {
                        const live = isOpenAttempt(attempt.status);
                        return (
                          <TableRow key={attempt.id}>
                            <TableCell className="pl-0 font-medium">
                              {attempt.studentName}
                              <span className="block text-xs font-normal text-muted-foreground sm:hidden">
                                {live && attempt.timeLeftSeconds !== null
                                  ? `${formatClock(attempt.timeLeftSeconds)} left`
                                  : attempt.submittedAt
                                    ? `Handed in ${formatTime(attempt.submittedAt)}`
                                    : '—'}
                              </span>
                            </TableCell>
                            <TableCell>
                              <StatusBadge status={attempt.status}>{attemptStatusLabel(attempt.status)}</StatusBadge>
                            </TableCell>
                            <TableCell className="hidden sm:table-cell">
                              {live && attempt.timeLeftSeconds !== null ? (
                                <div className="w-28 space-y-1">
                                  <Meter
                                    value={attempt.timeLeftSeconds}
                                    max={exam.durationMinutes * 60}
                                    toneByValue={{ danger: 10, warning: 25 }}
                                    label={`${attempt.studentName} has ${formatClock(attempt.timeLeftSeconds)} left`}
                                  />
                                  <span className="block font-mono text-xs text-muted-foreground">
                                    {formatClock(attempt.timeLeftSeconds)} left
                                  </span>
                                </div>
                              ) : attempt.submittedAt ? (
                                <span className="text-xs text-muted-foreground">
                                  Handed in {formatTime(attempt.submittedAt)}
                                  {attempt.elapsedSeconds !== null && (
                                    <span className="block">Started {formatTime(attempt.startedAt)}</span>
                                  )}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular">
                              {attempt.violationCount === 0 ? (
                                <span className="text-muted-foreground">0</span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-warning">
                                  <AlertTriangle className="size-3.5" />
                                  {formatNumber(attempt.violationCount)}
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="pr-0 text-right tabular">
                              {attempt.percentage !== null ? (
                                <>
                                  {formatPercent(attempt.percentage)}
                                  <span className="block text-xs text-muted-foreground">
                                    {formatScore(attempt.score, attempt.totalMarks)}
                                  </span>
                                </>
                              ) : (
                                <span className="text-muted-foreground">Not marked</span>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {attempts.length > 0 && exam.notStarted > 0 && (
                <p className="text-xs text-muted-foreground">
                  {pluralize(exam.notStarted, 'student')} in {exam.className ?? 'this class'}{' '}
                  {exam.notStarted === 1 ? 'has' : 'have'} not started.
                </p>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
