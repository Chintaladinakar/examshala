'use client';

import * as React from 'react';
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { formatDateShort } from '@/lib/format';
import type { StudentResult } from '@/lib/results-service';

const config = {
  percentage: { label: 'Score', color: 'var(--chart-1)' },
} satisfies ChartConfig;

/**
 * Score over time. Drawn only when there are enough marked results for a line
 * to mean anything; the caller checks `hasEnoughPoints`.
 */
export function hasEnoughPoints(results: StudentResult[]): boolean {
  return results.filter((r) => r.percentage !== null && r.completedAt).length >= 3;
}

export function ScoreTrend({ results }: { results: StudentResult[] }) {
  const points = React.useMemo(
    () =>
      results
        .filter((r) => r.percentage !== null && r.completedAt)
        .sort((a, b) => new Date(a.completedAt!).getTime() - new Date(b.completedAt!).getTime())
        .map((r) => ({
          label: formatDateShort(r.completedAt),
          percentage: r.percentage as number,
        })),
    [results]
  );

  return (
    <ChartContainer config={config} className="aspect-auto h-[200px] w-full">
      <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
        <YAxis
          domain={[0, 100]}
          ticks={[0, 50, 100]}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          width={40}
          tickFormatter={(value: number) => `${value}%`}
        />
        <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="line" />} />
        <Line
          type="monotone"
          dataKey="percentage"
          stroke="var(--color-percentage)"
          strokeWidth={2}
          dot={{ r: 2.5, fill: 'var(--color-percentage)' }}
          activeDot={{ r: 4 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ChartContainer>
  );
}
