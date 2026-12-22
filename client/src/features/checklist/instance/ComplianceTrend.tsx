import { lazy, Suspense } from 'react';
import { BarChart3 } from 'lucide-react';
import { ExportMenu, SelectDropdown, Skeleton } from '../../../components';
import { exportTitle, exportWholePct, type TableRows } from '../../../lib/exportTable';
import { BiCard, BiState } from '../../admin/biDashboard/BiCard';
import { trendBucketLabel, visibleTrendPoints } from '../../admin/analytics/analyticsDisplay';
import { useChecklistInstanceComplianceReportQuery } from '../../admin/analytics/useAnalyticsQueries';
import type { GroupBy } from '../../admin/analytics/GroupByControl';

const ReportTrendChart = lazy(() => import('../../admin/analytics/ReportTrendChart'));

const SERIES = [
  { key: 'complianceRate', label: 'Compliance', color: 'var(--color-status-verify)' },
  { key: 'completionRate', label: 'Questions done', color: 'var(--color-primary-500)' },
];

const GROUP_OPTIONS: { value: GroupBy; label: string }[] = [
  { value: 'day', label: 'By day' },
  { value: 'week', label: 'By week' },
  { value: 'month', label: 'By month' },
  { value: 'year', label: 'By year' },
];

interface ComplianceTrendProps {
  groupBy: GroupBy;
  onGroupByChange: (next: GroupBy) => void;
  from?: string;
  to?: string;
  storeId?: string;
  assigneeId?: string;
  includeDeleted: boolean;
  /** Who or where the figures are narrowed to, for the export's heading. */
  scopeLabel?: string;
}

const skeleton = <Skeleton className="h-64 w-full rounded-xl" />;

export const ComplianceTrend = ({ groupBy, onGroupByChange, from, to, storeId, assigneeId, includeDeleted, scopeLabel }: ComplianceTrendProps) => {
  const query = useChecklistInstanceComplianceReportQuery(groupBy, from, to, { includeDeleted, storeId, assigneeId });
  const data = query.data ?? [];
  const exportRows = (): TableRows => [
    ['Period', ...SERIES.map((s) => `${s.label} %`)],
    ...visibleTrendPoints(data, SERIES.map((s) => s.key), groupBy).map((row) => [trendBucketLabel(row.bucket, groupBy), exportWholePct(row.complianceRate), exportWholePct(row.completionRate)]),
  ];

  return (
    <BiCard
      icon={BarChart3}
      title="Over time"
      updating={query.isPlaceholderData}
      action={
        <div className="flex items-center gap-2">
          <div className="w-32"><SelectDropdown aria-label="Show the chart by" value={groupBy} options={GROUP_OPTIONS} onChange={onGroupByChange} triggerClassName="h-11" /></div>
          <ExportMenu
            iconOnly
            disabled={data.length === 0}
            aria-label="Export the chart figures"
            filename="checklist-compliance"
            sheetName="Compliance"
            title={exportTitle({ what: 'Checklist compliance over time', from, to, filters: { For: scopeLabel } })}
            getRows={exportRows}
            className="h-11 rounded-xl"
          />
        </div>
      }
    >
      <BiState loading={query.isPending} error={query.isError} onRetry={() => void query.refetch()} skeleton={skeleton}>
        <Suspense fallback={skeleton}>
          <ReportTrendChart data={data} series={SERIES} groupBy={groupBy} valueSuffix="%" yDomain={[0, 100]} chartType="bar" legendOnly />
        </Suspense>
      </BiState>
    </BiCard>
  );
};
