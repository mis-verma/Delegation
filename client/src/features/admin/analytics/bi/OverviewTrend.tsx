import { lazy, Suspense, useId, useMemo } from 'react';
import { BarChart3 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { EmptyState, InlineError, PANEL_CLASS, Skeleton } from '../../../../components';
import { MODULE_COLOR, OVERALL_COLOR } from '../../biDashboard/biDashboardData';
import { cellValue, moduleTitle, type BiModule } from './biMetrics';
import { autoPeriod, bucketText } from './biTimeUtils';
import { useBiMatrix } from './useBiMatrix';

const ReportTrendChart = lazy(() => import('../ReportTrendChart'));

const chartSkeleton = <Skeleton className="h-56 w-full rounded-xl" />;

interface OverviewTrendProps {
  from: string;
  to: string;
  module: BiModule;
}

/** The score as bars across the period, for whichever figure is picked in the strip above. */
export const OverviewTrend = ({ from, to, module }: OverviewTrendProps) => {
  const headingId = useId();
  const period = autoPeriod(from, to);
  const matrix = useBiMatrix({ from, to, view: 'department', period });
  const data = useMemo(
    () => (matrix.data?.total.cells ?? []).map((cell, i) => ({ bucket: bucketText(matrix.data!.period, matrix.data!.buckets[i]), score: cellValue(cell, module, 'score') })),
    [matrix.data, module],
  );
  const name = module === 'all' ? 'Overall score' : moduleTitle(module);

  return (
    <section aria-labelledby={headingId} className={cn(PANEL_CLASS, 'flex flex-col gap-3 p-4')}>
      <h2 id={headingId} className="t-section font-display font-bold text-text">{name}</h2>
      {matrix.isError && !matrix.data ? (
        <InlineError message="Couldn't load the chart." onRetry={() => void matrix.refetch()} />
      ) : !matrix.data ? (
        chartSkeleton
      ) : !data.some((p) => p.score !== null) ? (
        <EmptyState size="compact" icon={BarChart3} title="No scores in this period" />
      ) : (
        <Suspense fallback={chartSkeleton}>
          <ReportTrendChart
            data={data}
            series={[{ key: 'score', label: name, color: module === 'all' ? OVERALL_COLOR : MODULE_COLOR[module] }]}
            groupBy={period === 'day' ? 'day' : 'year'}
            valueSuffix="%"
            yDomain={[0, 100]}
            chartType="bar"
            compact
          />
        </Suspense>
      )}
    </section>
  );
};
