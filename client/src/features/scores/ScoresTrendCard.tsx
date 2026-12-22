import { lazy, Suspense, useMemo } from 'react';
import { BarChart3 } from 'lucide-react';
import { EmptyState, Skeleton } from '../../components';
import { MODULE_LABEL } from '../../lib/scoreLabels';
import type { ExplorerModule, ExplorerView } from '../../api/scores';
import type { MatrixParams } from '../../api/scores';
import { useBiMatrix } from '../admin/analytics/bi/useBiMatrix';
import { bucketText } from '../admin/analytics/bi/biTimeUtils';
import { trendPeriodFor, MODULE_COLOR, MODULES, OVERALL_COLOR } from '../admin/biDashboard/biDashboardData';
import { BiCard, BiState } from '../admin/biDashboard/BiCard';
import type { TrendSeries } from '../admin/analytics/ReportTrendChart';

const ReportTrendChart = lazy(() => import('../admin/analytics/ReportTrendChart'));

const OVERALL: TrendSeries = { key: 'overall', label: 'Overall', color: OVERALL_COLOR };

interface ScoresTrendCardProps {
  from: string;
  to: string;
  view: Exclude<ExplorerView, 'module'>;
  storeId?: string;
  departmentId?: string;
  parentId?: string;
  module?: ExplorerModule;
}

const chartSkeleton = <Skeleton className="h-64 w-full rounded-xl" />;

/** The same period a checklist, ticket or delegation falls due in, shown as smooth animated bars - the bar-chart twin of BiTrendCard's line, for the Scores page's own scope and filters. */
export const ScoresTrendCard = ({ from, to, view, storeId, departmentId, parentId, module }: ScoresTrendCardProps) => {
  const params: MatrixParams = useMemo(() => ({ from, to, view, period: trendPeriodFor(from, to), storeId, departmentId, parentId }), [from, to, view, storeId, departmentId, parentId]);
  const trend = useBiMatrix(params);

  const data = useMemo(
    () => (trend.data?.total.cells ?? []).map((cell, i) => ({
      bucket: bucketText(trend.data!.period, trend.data!.buckets[i]),
      overall: cell.totalDue > 0 ? cell.overall : null,
      checklist: cell.checklist.due > 0 ? cell.checklist.score : null,
      ticket: cell.ticket.due > 0 ? cell.ticket.score : null,
      delegation: cell.delegation.due > 0 ? cell.delegation.score : null,
    })),
    [trend.data],
  );
  // A module with nothing due in the period gets no legend chip: a row of greyed "No data" chips is noise.
  const series: TrendSeries[] = module
    ? [{ key: module, label: MODULE_LABEL[module], color: MODULE_COLOR[module] }]
    : [OVERALL, ...MODULES.filter((m) => data.some((row) => row[m] != null)).map((m) => ({ key: m, label: MODULE_LABEL[m], color: MODULE_COLOR[m] }))];
  const hasData = data.some((row) => series.some((s) => row[s.key as keyof typeof row] != null));

  return (
    <BiCard
      icon={BarChart3}
      title="Score by period"
      updating={trend.updating}
    >
      <BiState loading={trend.isPending} error={trend.isError} onRetry={() => void trend.refetch()} skeleton={chartSkeleton}>
        {hasData ? (
          <Suspense fallback={chartSkeleton}>
            <ReportTrendChart
              data={data}
              series={series}
              groupBy={trend.data?.period === 'day' ? 'day' : 'year'}
              valueSuffix="%"
              yDomain={[0, 100]}
              legendOnly
              chartType="bar"
            />
          </Suspense>
        ) : (
          <EmptyState icon={BarChart3} title="No scored work yet" description="Pick a longer period to see how the scores move." />
        )}
      </BiState>
    </BiCard>
  );
};
