'use client';

import * as React from 'react';
import { TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { Meter } from '@/components/app/meter';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatNumber, formatPercent } from '@/lib/format';

export type ReportRow = {
  studentId: string;
  name: string;
  present: number;
  absent: number;
  leave: number;
  halfDay: number;
  marked: number;
  totalDays: number;
  percentage: number;
};

/**
 * Per-student attendance for one month. The rate reads as a rule rather than a
 * number so a class scans in one pass: under 75% warns, under 60% is critical.
 */
export function ReportTable({
  rows,
  loading,
  empty,
}: {
  rows: ReportRow[];
  loading: boolean;
  empty: React.ReactNode;
}) {
  return (
    <TableFrame>
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4">Student</TableHead>
            <TableHead className="text-right">Present</TableHead>
            <TableHead className="text-right">Absent</TableHead>
            <TableHead className="hidden text-right lg:table-cell">Leave</TableHead>
            <TableHead className="hidden text-right lg:table-cell">Half day</TableHead>
            <TableHead className="hidden text-right md:table-cell">Days marked</TableHead>
            <TableHead className="w-44 pr-4">Rate</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableLoadingRows columns={7} />
          ) : rows.length === 0 ? (
            <>{empty}</>
          ) : (
            rows.map((row) => (
              <TableRow key={row.studentId}>
                <TableCell className="pl-4 font-medium">{row.name}</TableCell>
                <TableCell className="text-right tabular">{formatNumber(row.present)}</TableCell>
                <TableCell className="text-right tabular">{formatNumber(row.absent)}</TableCell>
                <TableCell className="hidden text-right tabular lg:table-cell">{formatNumber(row.leave)}</TableCell>
                <TableCell className="hidden text-right tabular lg:table-cell">{formatNumber(row.halfDay)}</TableCell>
                <TableCell className="hidden text-right tabular text-muted-foreground md:table-cell">
                  {formatNumber(row.marked)} / {formatNumber(row.totalDays)}
                </TableCell>
                <TableCell className="pr-4">
                  <div className="flex items-center gap-3">
                    <Meter
                      value={row.percentage}
                      toneByValue={{ danger: 60, warning: 75 }}
                      className="w-20 shrink-0"
                      label={`${row.name} attendance`}
                    />
                    <span className="w-12 shrink-0 text-right text-xs tabular text-muted-foreground">
                      {row.marked > 0 ? formatPercent(row.percentage, 0) : '—'}
                    </span>
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </TableFrame>
  );
}
