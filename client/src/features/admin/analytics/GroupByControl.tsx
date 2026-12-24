import { useMemo, type ReactNode } from 'react';
import type { DateRangeValue } from '../../../components';
import { SelectDropdown } from '../../../components/dropdown';
import { PeriodStepper } from '../../scores/PeriodStepper';
import { RefreshButton } from '../../scores/RefreshButton';
import { capWindowAtToday, windowLabel } from '../../scores/useScoreWindow';
import { useOrgToday } from '../../checklist/useOrgToday';
import { defaultWindow, parseDateParam, toDateParam } from './analyticsDisplay';

export type GroupBy = 'day' | 'week' | 'month' | 'year';

const GROUP_BY_OPTIONS: { value: GroupBy; label: string }[] = [
  { value: 'day', label: 'Day by day' },
  { value: 'week', label: 'Week by week' },
  { value: 'month', label: 'Month by month' },
  { value: 'year', label: 'Year by year' },
];

interface GroupBySelectProps {
  groupBy: GroupBy;
  onChange: (groupBy: GroupBy) => void;
}

export const GroupBySelect = ({ groupBy, onChange }: GroupBySelectProps) => (
  <div className="w-44">
    <SelectDropdown aria-label="Show the charts by" value={groupBy} onChange={onChange} options={GROUP_BY_OPTIONS} />
  </div>
);

interface AnalyticsControlBarProps {
  groupBy: GroupBy;
  range: DateRangeValue;
  onRangeChange: (range: DateRangeValue) => void;
  updatedAt?: number | null;
  isRefreshing?: boolean;
  /** Left out where the page has its own button that loads the figures. */
  onRefresh?: () => void;
  actions?: ReactNode;
}

/** The one control row on a report page: the period, a refresh button, and whatever the page adds, such as export. */
export const AnalyticsControlBar = ({ groupBy, range, onRangeChange, updatedAt, isRefreshing = false, onRefresh, actions }: AnalyticsControlBarProps) => {
  const today = useOrgToday();
  // With no period picked the figures cover the default stretch, so the row shows those dates.
  const shown = useMemo<{ from: Date; to: Date }>(() => {
    if (range.from && range.to) return { from: range.from, to: range.to };
    const fallback = defaultWindow(groupBy === 'year' ? 'month' : groupBy, parseDateParam(today) ?? undefined);
    return { from: new Date(fallback.from), to: new Date(fallback.to) };
  }, [range, groupBy, today]);
  const { from, to } = capWindowAtToday(toDateParam(shown.from), toDateParam(shown.to), today);

  return (
    <section aria-label="Period" className="flex flex-wrap items-center gap-2">
      <PeriodStepper
        from={from}
        to={to}
        today={today}
        label={windowLabel(from, to)}
        range={shown}
        onWindow={(nextFrom, nextTo) => onRangeChange({ from: parseDateParam(nextFrom), to: parseDateParam(nextTo > today ? today : nextTo) })}
        onRange={onRangeChange}
      />
      <div className="flex shrink-0 items-center gap-2 sm:ml-auto">
        {onRefresh && <RefreshButton updatedAt={updatedAt} isRefreshing={isRefreshing} onRefresh={onRefresh} />}
        {actions}
      </div>
    </section>
  );
};
