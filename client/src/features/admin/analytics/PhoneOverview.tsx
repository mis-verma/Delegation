import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { ArrowDownUp, ArrowRight, Building2, RefreshCw, ShieldQuestion, Store } from 'lucide-react';
import { Button, DateRangePicker, EmptyState, InlineError, PANEL_CLASS, Skeleton, type DateRangeValue } from '../../../components';
import { DeltaBadge } from '../../../components/deltaBadge/DeltaBadge';
import { asDelta, type Delta } from '../../../lib/percent';
import { cn } from '@/lib/utils';
import { STAT_PHONE_CENTER, STAT_ROW_PHONE_CENTER } from '../../../components/statSurface';
import type { ExplorerRow } from '../../../api/scores';
import { useScoreExplorer } from '../../scores/useScoreExplorer';
import { usePcApprovalBuckets } from '../../pc/usePcApprovalBuckets';
import { TONE_BAR, TONE_TEXT, toneOf } from '../../dashboard/scoreTone';
import { activePreset, presetRange, type PresetKey } from './presetRanges';
import type { TrendSeries } from './ReportTrendChart';
import type { OverviewScoreWindow } from './useOverviewScores';
import { useBiMatrix } from './bi/useBiMatrix';
import { autoPeriod, bucketText, previousWindow } from './bi/biTimeUtils';
import { cellValue, deltaOf, sortBiRows } from './bi/biMetrics';

const ReportTrendChart = lazy(() => import('./ReportTrendChart'));

export type BreakdownView = 'department' | 'store';

// The three everyday periods sit in one switch; Last month, 30 days and the quarter are quick choices in the date field.
const CHIPS: { key: PresetKey; label: string }[] = [
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'year', label: 'Year' },
];

const SERIES: TrendSeries[] = [{ key: 'overall', label: 'Overall score', color: 'var(--color-vivid-blue)' }];
const BREAKDOWN_PREVIEW = 6;

const pctChange = (cur: number | null, prev: number | null | undefined): number | null => {
  if (cur === null || prev === null || prev === undefined) return null;
  if (prev === 0) return cur === 0 ? 0 : null;
  return Math.round(((cur - prev) / prev) * 100);
};

const round1 = (v: number) => Math.round(v * 10) / 10;

const overallOf = (row?: ExplorerRow) => (row && row.totalDue > 0 ? row.overall : null);
const completionOf = (row?: ExplorerRow) => (row && row.checklist.due > 0 ? row.checklist.completion : null);
const lateOf = (row?: ExplorerRow) => (row ? row.checklist.late + row.ticket.late + row.delegation.late : null);

interface KpiTileProps {
  label: string;
  value: string;
  valueClass?: string;
  delta?: Delta | null;
  lowerIsBetter?: boolean;
  icon?: ReactNode;
}

const KpiTile = ({ label, value, valueClass, delta = null, lowerIsBetter, icon }: KpiTileProps) => (
  <div className={cn(PANEL_CLASS, STAT_PHONE_CENTER, 'flex min-w-0 flex-col gap-1.5 p-2 sm:gap-2 sm:p-3.5')}>
    <div className={cn(STAT_ROW_PHONE_CENTER, 'flex min-w-0 items-center gap-1.5')}>
      <span className="hidden sm:inline-flex">{icon}</span>
      <p className="line-clamp-2 t-meta font-display font-semibold text-text-muted leading-snug">{label}</p>
    </div>
    <p className={cn('t-section font-display font-bold tabular-nums leading-none text-text sm:t-stat', valueClass)}>{value}</p>
    <div className="hidden sm:block">
      <DeltaBadge delta={delta} lowerIsBetter={lowerIsBetter} />
    </div>
  </div>
);

interface PhoneOverviewProps {
  scoreWindow: OverviewScoreWindow | null;
  range: DateRangeValue;
  onRangeChange: (range: DateRangeValue) => void;
  isRefreshing: boolean;
  onRefresh: () => void;
  actions: ReactNode;
  onOpenScores: (view: BreakdownView) => void;
  footer: ReactNode;
}

export const PhoneOverview = ({ scoreWindow: win, range, onRangeChange, isRefreshing, onRefresh, actions, onOpenScores, footer }: PhoneOverviewProps) => {
  const [breakdownView, setBreakdownView] = useState<BreakdownView>('department');
  const [lowestFirst, setLowestFirst] = useState(true);
  const [showAll, setShowAll] = useState(false);

  const from = win?.from;
  const to = win?.to;
  const prior = useMemo(() => (from && to ? previousWindow(from, to) : null), [from, to]);

  const totals = useScoreExplorer(from && to ? { from, to, view: 'department' } : null);
  const priorTotals = useScoreExplorer(prior ? { from: prior.from, to: prior.to, view: 'department' } : null);
  const breakdown = useScoreExplorer(from && to ? { from, to, view: breakdownView } : null);

  const period = from && to ? autoPeriod(from, to) : 'day';
  const matrix = useBiMatrix(from && to ? { from, to, view: 'department', period } : null);
  const approvals = usePcApprovalBuckets();

  const cur = totals.data?.total;
  const prev = priorTotals.data?.total;
  const overall = overallOf(cur);
  const overallPrev = overallOf(prev);
  const completion = completionOf(cur);
  const completionPrev = completionOf(prev);
  const late = lateOf(cur);
  const latePrev = lateOf(prev);
  const kpiLoading = totals.isPending && !totals.data;
  const kpiFailed = totals.isError && !totals.data;

  const trend = useMemo(() => {
    const data = matrix.data;
    if (!data) return [];
    return data.total.cells.map((cell, i) => {
      const b = data.buckets[i];
      return {
        bucket: bucketText(data.period, b),
        overall: cellValue(cell, 'all', 'score'),
      };
    });
  }, [matrix.data]);
  const trendHasScores = trend.some((p) => p.overall !== null);

  const rows = useMemo(
    () => sortBiRows(breakdown.data?.rows ?? [], 'all', 'score', lowestFirst),
    [breakdown.data, lowestFirst],
  );
  const visibleRows = showAll ? rows : rows.slice(0, BREAKDOWN_PREVIEW);
  const BreakdownIcon = breakdownView === 'store' ? Store : Building2;

  const active = useMemo(() => activePreset(range, new Date()), [range]);

  return (
    <div className="flex w-full flex-col gap-6">
      <section aria-label="Period" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="t-section font-display font-bold text-text">Period</h2>
          <div className="flex shrink-0 items-center gap-2">
            {actions}
            <Button variant="ghost" size="sm" onClick={onRefresh} disabled={isRefreshing} aria-label="Refresh numbers" className="pointer-coarse:min-h-11">
              <RefreshCw size={14} aria-hidden="true" className={cn(isRefreshing && 'animate-spin')} />
            </Button>
          </div>
        </div>
        <div role="group" aria-label="Date range" className="grid grid-cols-3 gap-1 rounded-xl bg-surface-hover/60 p-1">
          {CHIPS.map(({ key, label }) => {
            const on = active === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                onClick={() => onRangeChange(presetRange(key, new Date()))}
                className={cn(
                  'min-h-11 rounded-lg px-2 t-meta font-display font-semibold outline-none transition-colors duration-150 ease-out cursor-pointer focus-visible:ring-2 focus-visible:ring-primary-500/40',
                  on ? 'bg-surface text-text shadow-sm' : 'text-text-muted hover:text-text',
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
        <DateRangePicker value={range} onChange={onRangeChange} placeholder="Custom dates" pastPresets className="w-full" />
      </section>

      <section aria-label="Key numbers" className="flex flex-col gap-3">
        <h2 className="t-section font-display font-bold text-text">Key numbers</h2>
        {kpiFailed ? (
          <InlineError message="We couldn't load the key numbers." onRetry={() => void totals.refetch()} />
        ) : kpiLoading ? (
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32 w-full rounded-2xl" />)}
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            <KpiTile
              label="Score"
              value={overall === null ? '–' : `${round1(overall)}%`}
              valueClass={TONE_TEXT[toneOf(overall)]}
              delta={asDelta(deltaOf(overall, overallPrev), '%')}
            />
            <KpiTile
              label="Filled"
              value={completion === null ? '–' : `${Math.round(completion)}%`}
              valueClass={TONE_TEXT[toneOf(completion)]}
              delta={asDelta(deltaOf(completion, completionPrev), '%')}
            />
            <KpiTile
              label="Late"
              value={late === null ? '–' : String(late)}
              valueClass={late ? 'text-danger' : 'text-text'}
              delta={asDelta(pctChange(late, latePrev), '%')}
              lowerIsBetter
            />
            <KpiTile
              label="Approvals"
              icon={<ShieldQuestion size={14} aria-hidden="true" className="text-text-muted" />}
              value={String(approvals.total.pending)}
              valueClass={approvals.total.old > 0 ? 'text-danger' : 'text-text'}
            />
          </div>
        )}
      </section>

      <section aria-label="Score trend" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="t-section font-display font-bold text-text">Trend</h2>
        </div>
        <div className={cn(PANEL_CLASS, 'p-3')}>
          {matrix.isError && !matrix.data ? (
            <InlineError message="We couldn't load the trend." onRetry={() => void matrix.refetch()} />
          ) : matrix.isPending && !matrix.data ? (
            <Skeleton className="h-72 w-full rounded-xl" />
          ) : !trendHasScores ? (
            <EmptyState size="compact" icon={ShieldQuestion} title="No scores in this period" />
          ) : (
            <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
              <ReportTrendChart
                data={trend}
                series={SERIES}
                groupBy={period === 'day' ? 'day' : 'year'}
                valueSuffix="%"
                yDomain={[0, 100]}
                chartType="bar"
                compact
              />
            </Suspense>
          )}
        </div>
      </section>

      <section aria-label="Breakdown" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="t-section font-display font-bold text-text">Breakdown</h2>
          <Button variant="ghost" size="sm" onClick={() => setLowestFirst((v) => !v)} aria-pressed={lowestFirst} className="pointer-coarse:min-h-11">
            <ArrowDownUp size={16} aria-hidden="true" />
            {lowestFirst ? 'Low first' : 'High first'}
          </Button>
        </div>

        <div role="group" aria-label="Group by" className="grid grid-cols-2 gap-1 rounded-xl bg-surface-hover/60 p-1">
          {(['department', 'store'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={breakdownView === v}
              onClick={() => { setBreakdownView(v); setShowAll(false); }}
              className={cn(
                'min-h-11 rounded-lg t-meta font-display font-semibold outline-none transition-colors duration-150 ease-out cursor-pointer focus-visible:ring-2 focus-visible:ring-primary-500/40',
                breakdownView === v ? 'bg-surface text-text shadow-sm' : 'text-text-muted hover:text-text',
              )}
            >
              {v === 'department' ? 'Departments' : 'Stores'}
            </button>
          ))}
        </div>

        {breakdown.isError && !breakdown.data ? (
          <InlineError message="We couldn't load the breakdown." onRetry={() => void breakdown.refetch()} />
        ) : breakdown.isPending && !breakdown.data ? (
          <div className="flex flex-col gap-2">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState size="compact" icon={BreakdownIcon} title="No data" />
        ) : (
          <>
            <ul className={cn(PANEL_CLASS, 'flex flex-col divide-y divide-border/60 overflow-hidden')} aria-label={breakdownView === 'store' ? 'Stores' : 'Departments'}>
              {visibleRows.map((row) => {
                const value = overallOf(row);
                const tone = toneOf(value);
                return (
                  <li key={row.id} className="flex flex-col gap-2 px-3.5 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 flex-1 t-card font-display font-bold text-text leading-snug">{row.name}</p>
                      <span className={cn('shrink-0 t-card font-display font-bold tabular-nums', TONE_TEXT[tone])}>
                        {value === null ? '–' : `${round1(value)}%`}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-hover" aria-hidden="true">
                      <div className={cn('h-full rounded-full transition-[width] duration-300 ease-out', TONE_BAR[tone])} style={{ width: `${Math.min(100, Math.max(0, value ?? 0))}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="flex items-center justify-between gap-2">
              {rows.length > BREAKDOWN_PREVIEW ? (
                <Button variant="ghost" size="sm" onClick={() => setShowAll((v) => !v)} className="pointer-coarse:min-h-11">
                  {showAll ? 'Show less' : `Show all ${rows.length}`}
                </Button>
              ) : <span aria-hidden />}
              <Button variant="ghost" size="sm" onClick={() => onOpenScores(breakdownView)} className="pointer-coarse:min-h-11">
                Full ranking
                <ArrowRight size={16} aria-hidden="true" />
              </Button>
            </div>
          </>
        )}
      </section>

      {footer}
    </div>
  );
};
