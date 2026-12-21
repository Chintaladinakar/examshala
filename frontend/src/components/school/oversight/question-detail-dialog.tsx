'use client';

import * as React from 'react';
import { Ban, Check } from 'lucide-react';
import {
  answerText,
  difficultyLabel,
  optionList,
  questionTypeLabel,
  type Question,
} from '@/components/school/question-bank/question-model';
import { DetailList } from '@/components/app/panel';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

export function reviewStatusLabel(status: string): string {
  return status === 'pending' ? 'Awaiting approval' : status === 'rejected' ? 'Sent back' : 'Approved';
}

/**
 * One question as the author wrote it, so a principal can read the whole thing
 * — choices, answer and explanation — before approving it. Read-only: editing
 * belongs to the author's own question bank.
 */
export function QuestionDetailDialog({
  question,
  canReview,
  onOpenChange,
  onReview,
}: {
  question: Question | null;
  canReview: boolean;
  onOpenChange: (open: boolean) => void;
  onReview: (question: Question, action: 'approve' | 'reject') => void;
}) {
  const options = optionList(question?.options);
  const answer = answerText(question?.correctAnswer);
  const pending = question?.reviewStatus === 'pending';

  return (
    <Dialog open={question !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Question</DialogTitle>
          <DialogDescription>
            {question
              ? [questionTypeLabel(question.type), difficultyLabel(question.difficulty), question.subject]
                  .filter(Boolean)
                  .join(' · ')
              : null}
          </DialogDescription>
        </DialogHeader>

        {question && (
          <div className="max-h-[60vh] space-y-4 overflow-y-auto">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={question.reviewStatus}>{reviewStatusLabel(question.reviewStatus)}</StatusBadge>
              {question.tags?.slice(0, 4).map((tag) => (
                <span key={tag} className="rounded-full border px-2 text-xs text-muted-foreground">
                  {tag}
                </span>
              ))}
            </div>

            <p className="text-sm whitespace-pre-wrap">{question.questionText}</p>

            {options.length > 0 && (
              <ol className="divide-y rounded-lg border text-sm">
                {options.map((option, i) => {
                  const correct = answer !== null && option === answer;
                  return (
                    <li key={`${option}-${i}`} className="flex items-start gap-2 px-3 py-2">
                      <span className="w-4 shrink-0 text-xs text-muted-foreground tabular">{i + 1}</span>
                      <span className={cn('min-w-0 flex-1', correct && 'font-medium')}>{option}</span>
                      {correct && (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs text-success">
                          <Check className="size-3.5" />
                          Answer
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}

            {options.length === 0 && answer && (
              <DetailList items={[{ label: 'Expected answer', value: answer }]} />
            )}

            {question.explanation && (
              <div className="space-y-1">
                <p className="text-sm font-medium">Explanation</p>
                <p className="text-sm whitespace-pre-wrap text-muted-foreground">{question.explanation}</p>
              </div>
            )}

            <DetailList
              items={[
                { label: 'Chapter', value: question.chapter || '—' },
                { label: 'Topic', value: question.topic || '—' },
                { label: 'Written by', value: question.CreatedBy?.name ?? '—' },
                { label: 'Added', value: question.createdAt ? formatDate(question.createdAt) : '—' },
                ...(question.reviewNote
                  ? [{ label: pending ? 'Note' : 'Review note', value: question.reviewNote }]
                  : []),
              ]}
            />
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {canReview && question && question.reviewStatus === 'pending' && (
            <Button type="button" variant="outline" onClick={() => onReview(question, 'reject')}>
              <Ban />
              Send back
            </Button>
          )}
          {canReview && question && question.reviewStatus !== 'approved' && (
            <Button type="button" onClick={() => onReview(question, 'approve')}>
              <Check />
              Approve
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
