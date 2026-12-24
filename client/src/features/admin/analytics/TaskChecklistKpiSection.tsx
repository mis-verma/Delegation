import { KpiSectionShell } from './KpiSectionShell';
import { DelegationScoreStrip } from './DelegationScoreStrip';
import { useTaskComplianceReportQuery } from './useAnalyticsQueries';
import { latestWithTrend, formatPercent } from './analyticsDisplay';
import type { GroupBy } from './GroupByControl';

interface TaskChecklistKpiSectionProps {
  groupBy: GroupBy;
  from?: string;
  to?: string;
  windowFrom?: string;
  windowTo?: string;
  isOrgWideRole: boolean;
}

const NOTHING_COUNTED = 'Nothing counted in this period';

export const TaskChecklistKpiSection = ({ groupBy, from, to, windowFrom, windowTo, isOrgWideRole }: TaskChecklistKpiSectionProps) => {
  const hasRange = Boolean(from && to);
  const chartQuery = useTaskComplianceReportQuery(groupBy, from, to);
  const cardQuery = useTaskComplianceReportQuery(hasRange ? 'none' : groupBy, from, to);
  const { data: rows } = cardQuery;
  const isPending = cardQuery.isPending || chartQuery.isPending;
  const isError = cardQuery.isError || chartQuery.isError;
  const refetch = () => Promise.all([cardQuery.refetch(), chartQuery.refetch()]);
  const completion = latestWithTrend(rows, 'completionRate', 'rate');
  const quality = latestWithTrend(rows, 'qualityRate', 'rate');
  const href = isOrgWideRole ? '/tasks/team' : '/tasks';

  return (
    <div className="flex flex-col gap-3">
      <DelegationScoreStrip from={windowFrom} to={windowTo} isOrgWideRole={isOrgWideRole} />
      <KpiSectionShell
        title="Checklist items inside delegations"
        isPending={isPending}
        isError={isError}
        errorMessage="Could not load the delegation figures."
        error={cardQuery.error ?? chartQuery.error}
        onRetry={() => void refetch()}
        from={from}
        to={to}
        summaryRows={rows}
        cards={[
          {
            label: 'Checklist items done',
            value: formatPercent(completion.value),
            raw: completion.value,
            unit: '%',
            hasData: completion.value != null,
            noDataText: NOTHING_COUNTED,
            trend: completion.trend,
            href,
          },
          {
            label: 'Photo quality',
            value: formatPercent(quality.value),
            raw: quality.value,
            unit: '%',
            hasData: quality.value != null,
            noDataText: 'No items need a photo yet',
            trend: quality.trend,
            href,
          },
        ]}
        chart={{
          data: chartQuery.data ?? [],
          groupBy,
          series: [
            { key: 'completionRate', label: 'Items done', color: 'var(--color-primary-500)' },
            { key: 'qualityRate', label: 'Photo quality', color: 'var(--color-success)' },
          ],
          valueSuffix: '%',
          yDomain: [0, 100],
        }}
      />
    </div>
  );
};
