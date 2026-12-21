'use client';

import * as React from 'react';
import { RotateCw } from 'lucide-react';
import { TableEmptyRow, TableFrame } from '@/components/app/data-table';
import { Meter } from '@/components/app/meter';
import { PageHeader } from '@/components/app/page-header';
import { StatStrip } from '@/components/app/stat-strip';
import { ErrorState } from '@/components/app/states';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatPercent, pluralize } from '@/lib/format';
import type { StudentLeaderboardData } from '@/lib/student/data';
import { cn } from '@/lib/utils';

/**
 * Class standings, ranked by the average percentage across published exam
 * results. The server renders the first list; "Refresh" re-reads it.
 */
export function LeaderboardInteractive({ data: initial }: { data: StudentLeaderboardData }) {
  const [data, setData] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);

  React.useEffect(() => setData(initial), [initial]);

  const refresh = React.useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await api.get<StudentLeaderboardData>('/api/proxy/api/student/leaderboard');
      setData({ rankings: next?.rankings ?? [], myRank: next?.myRank ?? null });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }, []);

  const rankings = data?.rankings ?? [];
  const mine = data?.myRank ?? null;

  return (
    <>
      <PageHeader
        title="Leaderboard"
        description="Everyone in your classes, ranked by their average score across published exams."
        actions={
          <Button variant="outline" onClick={() => void refresh()} disabled={busy}>
            <RotateCw className={busy ? 'animate-spin' : undefined} />
            Refresh
          </Button>
        }
      />

      <div className="space-y-6">
        {mine && (
          <StatStrip
            stats={[
              { label: 'Your rank', value: `#${mine.rank}` },
              { label: 'Your average', value: formatPercent(mine.averageScore) },
            ]}
          />
        )}

        {error ? <ErrorState error={error} compact onRetry={() => void refresh()} /> : null}

        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-16 pl-4">Rank</TableHead>
                <TableHead>Student</TableHead>
                <TableHead className="w-48 text-right">Average</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rankings.length === 0 ? (
                <TableEmptyRow
                  columns={3}
                  title="No rankings yet"
                  description="Standings appear once exam results are published for your classes."
                />
              ) : (
                rankings.map((row) => {
                  const isMe = mine?.studentId === row.studentId;
                  return (
                    <TableRow key={row.studentId} className={cn(isMe && 'bg-accent hover:bg-accent')}>
                      <TableCell className="pl-4 tabular">{row.rank}</TableCell>
                      <TableCell className="font-medium">
                        <span className="truncate">{row.name}</span>
                        {isMe && <span className="ml-2 text-xs font-normal text-muted-foreground">You</span>}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-3">
                          <Meter
                            value={row.averageScore}
                            className="hidden w-24 shrink-0 sm:block"
                            label={`${row.name} average`}
                          />
                          <span className="tabular">{formatPercent(row.averageScore)}</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableFrame>

        {rankings.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {rankings.length >= 20
              ? `Showing the top ${pluralize(rankings.length, 'student')} by average score.`
              : 'Averages cover every exam result published to your classes.'}
          </p>
        )}
      </div>
    </>
  );
}
