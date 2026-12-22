import { useMemo, useState } from 'react';
import { Activity } from 'lucide-react';
import { Area, Bar, Cell, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { cn } from '@/lib/utils';
import { FAIR_FROM, GOOD_FROM } from '../../../lib/scoreBands';
import { EmptyState } from '../../../components';
import { useIsMobile } from '../../../lib/useMediaQuery';
import { formatPercent, signOf, TREND_ICON, trendAxisLabel, trendBucketLabel, trendTrimNote, VERDICT_TEXT, verdictOf, visibleTrendPoints } from './analyticsDisplay';

export interface TrendSeries {
  key: string;
  label: string;
  color: string;
}

export type TrendGroupBy = 'day' | 'week' | 'month' | 'year' | 'none';

const labelFor = trendBucketLabel;

const formatValue = (value: number | null | undefined, valueSuffix: string) => {
  if (value == null) return 'No data';
  if (valueSuffix === '%') return formatPercent(value);
  return `${Math.round(value * 10) / 10}${valueSuffix}`;
};

const formatDelta = (delta: number, valueSuffix: string) => {
  const rounded = Math.round(Math.abs(delta) * 10) / 10;
  if (rounded === 0) return 'No change';
  const sign = delta > 0 ? '+' : '-';
  return valueSuffix === '%' ? `${sign}${rounded} pts` : `${sign}${rounded}${valueSuffix}`;
};

type Row = Record<string, unknown>;

const numberAt = (row: Row | undefined, key: string): number | null => {
  const v = row?.[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};

const previousValue = (points: Row[], index: number, key: string): number | null => {
  for (let i = index - 1; i >= 0; i--) {
    const v = numberAt(points[i], key);
    if (v !== null) return v;
  }
  return null;
};

interface ChartTooltipProps {
  active?: boolean;
  label?: string;
  payload?: { value: number; name: string; color: string; dataKey?: string }[];
  valueSuffix?: string;
  formatLabel: (bucket: string) => string;
  points: Row[];
  series: TrendSeries[];
}

const ChartTooltip = ({ active, payload, label, valueSuffix = '', formatLabel, points, series }: ChartTooltipProps) => {
  if (!active || !payload?.length) return null;
  const index = points.findIndex((row) => String(row.bucket) === label);
  return (
    <div className="flex min-w-48 flex-col gap-2 rounded-xl border border-border bg-surface p-3">
      <p className="t-meta font-display font-bold text-text-secondary">{label ? formatLabel(label) : ''}</p>
      {payload.map((p) => {
        const key = series.find((s) => s.label === p.name)?.key ?? p.dataKey ?? '';
        const before = index > 0 ? previousValue(points, index, key) : null;
        const delta = before !== null && typeof p.value === 'number' ? p.value - before : null;
        return (
          <div key={p.name} className="flex items-center justify-between gap-5">
            <div className="flex items-center gap-2">
              <span className="h-1 w-3.5 shrink-0 rounded-full" style={{ background: p.color }} />
              <span className="t-card font-display text-text-secondary">{p.name}</span>
            </div>
            <div className="flex items-baseline gap-2">
              {delta !== null && delta !== 0 && (
                <span className={cn('t-meta font-display font-semibold tabular-nums', valueSuffix === '%' ? (delta > 0 ? 'text-success' : 'text-danger') : 'text-text-muted')}>{formatDelta(delta, valueSuffix)}</span>
              )}
              <span className="t-card font-display font-bold text-text tabular-nums">{formatValue(p.value, valueSuffix)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
};

const CHART_HEIGHT = 260;
const COMPACT_CHART_HEIGHT = 220;
const GOOD_LINE = 80;

export interface ReportTrendChartProps {
  data: Record<string, unknown>[];
  series: TrendSeries[];
  groupBy: TrendGroupBy;
  valueSuffix?: string;
  yDomain?: [number | 'auto' | ((value: number) => number), number | 'auto' | ((value: number) => number)];
  compact?: boolean;
  /** Name each line in a row of pills, with its period average, instead of the big latest figures. */
  legendOnly?: boolean;
  /** 'area' (default): a smooth filled line. 'bar': rounded, animated bars per period. */
  chartType?: 'area' | 'bar';
}

/** A small swatch next to a series' name: a line for the area chart, a filled bar for the bar chart. Colour alone tells the lines apart, so all of them stay solid. */
const SeriesSwatch = ({ color, chartType, width = 18 }: { color: string; chartType: 'area' | 'bar'; width?: number }) => (
  <svg width={width} height="10" className="shrink-0" aria-hidden="true">
    {chartType === 'bar'
      ? <rect x="1" y="1" width={width - 2} height="8" rx="2" fill={color} />
      : <line x1="1" y1="5" x2={width - 1} y2="5" stroke={color} strokeWidth="3" strokeLinecap="round" />}
  </svg>
);

/** The key for the faint 80% line, outside the plot so it never sits on a bar or a line. */
const GoodKey = () => (
  <span className="inline-flex items-center gap-1.5 whitespace-nowrap t-meta font-display font-semibold text-success-strong dark:text-success">
    <svg width="18" height="10" className="shrink-0" aria-hidden="true">
      <line x1="1" y1="5" x2="17" y2="5" stroke="var(--color-success)" strokeWidth="2" strokeOpacity={0.5} strokeLinecap="round" />
    </svg>
    Good, 80% and up
  </span>
);

/** One score series as bars: each bar takes its band colour, so no target line is needed to read it. */
const BANDS = [
  { key: 'good', label: `Good, ${GOOD_FROM}% and up`, top: 'var(--color-chart-good)', base: 'var(--color-chart-good-light)' },
  { key: 'fair', label: `Fair, ${FAIR_FROM} to ${GOOD_FROM - 1}%`, top: 'var(--color-chart-fair)', base: 'var(--color-chart-fair-light)' },
  { key: 'low', label: `Low, under ${FAIR_FROM}%`, top: 'var(--color-chart-low)', base: 'var(--color-chart-low-light)' },
] as const;
const bandFill = (value: number | null) => (value === null ? 'transparent' : `url(#trend-band-${BANDS[value >= GOOD_FROM ? 0 : value >= FAIR_FROM ? 1 : 2].key})`);

const BandKey = () => (
  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
    {BANDS.map((b) => (
      <span key={b.key} className="inline-flex items-center gap-1.5 whitespace-nowrap t-meta font-display font-semibold text-text-secondary">
        <span className="size-2.5 shrink-0 rounded-sm" style={{ background: `linear-gradient(${b.top}, ${b.base})` }} aria-hidden="true" />
        {b.label}
      </span>
    ))}
  </span>
);

/** About this many x-axis labels fit, so every step-th bucket is named, counted back from the latest one. */
const MAX_TICKS = { phone: 5, compact: 6, wide: 10 } as const;

interface SeriesFigure {
  series: TrendSeries;
  latest: number | null;
  delta: number | null;
  average: number | null;
  /** The bucket the latest figure comes from, when the chart runs on past it. */
  staleBucket: string | null;
}

const figureFor = (points: Row[], s: TrendSeries): SeriesFigure => {
  const values = points.map((row) => numberAt(row, s.key));
  let lastIndex = -1;
  values.forEach((v, i) => { if (v !== null) lastIndex = i; });
  const latest = lastIndex >= 0 ? values[lastIndex] : null;
  const before = lastIndex >= 0 ? previousValue(points, lastIndex, s.key) : null;
  const present = values.filter((v): v is number => v !== null);
  return {
    series: s,
    latest,
    delta: latest !== null && before !== null ? latest - before : null,
    average: present.length ? present.reduce((a, b) => a + b, 0) / present.length : null,
    staleBucket: lastIndex >= 0 && lastIndex < points.length - 1 ? String(points[lastIndex].bucket) : null,
  };
};

export const ReportTrendChart = ({ data, series, groupBy, valueSuffix = '', yDomain, compact = false, legendOnly = false, chartType = 'area' }: ReportTrendChartProps) => {
  const isMobile = useIsMobile();
  const points = useMemo(() => visibleTrendPoints(data, series.map((s) => s.key), groupBy), [data, groupBy, series]);
  const trimNote = trendTrimNote(data.length, points.length, groupBy);
  const hasValues = useMemo(() => points.some((row) => series.some((s) => row[s.key] != null)), [points, series]);
  const isPercent = valueSuffix === '%';
  const figures = useMemo(() => series.map((s) => figureFor(points, s)), [points, series]);
  const single = series.length === 1;
  // Grouped bars for several series over a month are slivers, so bar mode shows one series at a time.
  const pickable = chartType === 'bar' && !single;
  const withData = figures.filter((f) => f.average !== null).map((f) => f.series);
  const withoutData = figures.filter((f) => f.latest === null).map((f) => f.series.label);
  const [pickedKey, setPickedKey] = useState<string | undefined>(undefined);
  // A series with no figures in this period can't be picked, so the choice falls back to the first one that has some.
  const picked = withData.find((s) => s.key === pickedKey) ?? withData[0] ?? series[0];
  const drawn = pickable && picked ? [picked] : series;

  // Evenly spaced labels: the gaps stay equal instead of the axis dropping whichever labels collide.
  const labelled = useMemo(() => {
    const max = isMobile ? MAX_TICKS.phone : compact ? MAX_TICKS.compact : MAX_TICKS.wide;
    const step = Math.max(1, Math.ceil(points.length / max));
    return new Set(points.filter((_, i) => (points.length - 1 - i) % step === 0).map((row) => String(row.bucket)));
  }, [points, isMobile, compact]);

  const formatLabel = useMemo(() => (bucket: string) => labelFor(bucket, groupBy), [groupBy]);

  const summary = useMemo(() => {
    const latest = points[points.length - 1];
    const previous = points.length > 1 ? points[points.length - 2] : undefined;
    if (!latest) return '';
    const parts = series.map((s) => {
      const now = formatValue(latest[s.key] as number | null | undefined, valueSuffix);
      const before = previous ? `, previous ${formatValue(previous[s.key] as number | null | undefined, valueSuffix)}` : '';
      return `${s.label} ${now}${before}`;
    });
    return `Trend chart for ${formatLabel(String(latest.bucket))}. ${parts.join('. ')}.`;
  }, [points, series, valueSuffix, formatLabel]);

  if (!points.length || !hasValues) {
    return (
      <EmptyState
        size="compact"
        icon={Activity}
        title="Nothing to show for this period"
        description="Pick a longer period, or wait for work to come due."
      />
    );
  }

  if (points.filter((row) => series.some((s) => row[s.key] != null)).length < 2) {
    return (
      <EmptyState
        size="compact"
        icon={Activity}
        title="Not enough data for a trend yet"
        description="A trend line needs at least two periods with figures. Try a longer period or a smaller Show by."
      />
    );
  }

  const showGoodLine = isPercent && Array.isArray(yDomain) && yDomain[1] === 100;
  const banded = chartType === 'bar' && showGoodLine && drawn.length === 1;
  // Compact charts have no room for a key, so they keep a small label on the line itself.
  const goodLabelInside = compact && !isMobile;

  return (
    <div className="flex flex-col gap-4">
      {legendOnly && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex flex-wrap gap-2" role={pickable ? 'group' : undefined} aria-label={pickable ? 'Pick what the bars show, with the average for the period' : 'Lines on the chart, with the average for the period'}>
            {figures.map(({ series: s, average }) => {
              const body = (
                <>
                  {!banded && <SeriesSwatch color={s.color} chartType={chartType} width={12} />}
                  {s.label}
                  {/* "avg" because this is the mean of the bars, which can differ from the period's own score shown elsewhere. */}
                  <span className={cn('tabular-nums', average === null ? 'font-medium text-text-light' : 'text-text')}>{average !== null && 'avg '}{formatValue(average, valueSuffix)}</span>
                </>
              );
              if (!pickable) {
                return <span key={s.key} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-surface-hover/70 px-2.5 ring-1 ring-inset ring-border t-meta font-display font-semibold text-text-secondary">{body}</span>;
              }
              const on = s.key === picked?.key;
              const empty = average === null;
              return (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={on}
                  disabled={empty}
                  title={empty ? 'Nothing due in this period' : undefined}
                  onClick={() => setPickedKey(s.key)}
                  // The picked pill takes its series' own colour, so it reads as the key for the bars below.
                  style={on ? { background: `color-mix(in oklab, ${s.color} 12%, var(--color-surface))`, ['--tw-ring-color' as string]: s.color } : undefined}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-lg px-3 ring-inset t-meta font-display font-semibold outline-none transition-[background-color,box-shadow,color,transform] duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 pointer-coarse:h-11 motion-reduce:transition-none',
                    on && 'ring-2 text-text',
                    !on && !empty && 'cursor-pointer bg-surface text-text-secondary ring-1 ring-border hover:ring-border-hover hover:bg-surface-hover active:scale-[0.985]',
                    empty && 'cursor-not-allowed bg-surface text-text-light ring-1 ring-border/60 opacity-60',
                  )}
                >
                  {body}
                </button>
              );
            })}
          </div>
          {banded ? <BandKey /> : showGoodLine && <GoodKey />}
        </div>
      )}
      {!compact && !legendOnly && (
      <div className="flex flex-wrap gap-x-8 gap-y-3" aria-label="Latest figures">
        {figures.filter((f) => f.latest !== null).map(({ series: s, latest, delta, average, staleBucket }) => {
          const sign = signOf(delta);
          const deltaTone = isPercent ? VERDICT_TEXT[verdictOf(sign)] : 'text-text-muted';
          const DeltaIcon = TREND_ICON[sign];
          return (
            <div key={s.key} className="flex min-w-0 flex-col gap-1">
              <span className="flex items-center gap-2 t-meta font-display font-semibold text-text-secondary">
                <SeriesSwatch color={s.color} chartType={chartType} width={22} />
                <span className="truncate">{s.label}</span>
              </span>
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="t-stat font-display font-extrabold leading-none tabular-nums text-text">{formatValue(latest, valueSuffix)}</span>
                {delta !== null && (
                  // Plain coloured words, so the change reads as a note on the figure rather than a second badge.
                  <span className={cn('inline-flex items-center gap-0.5 t-meta font-display font-semibold tabular-nums', deltaTone)} title="Compared with the previous period">
                    <DeltaIcon size={14} aria-hidden="true" />
                    {formatDelta(delta, valueSuffix)}
                  </span>
                )}
              </span>
              {average !== null && (
                <span className="t-meta font-medium text-text-muted">
                  {staleBucket && `As of ${trendAxisLabel(staleBucket, groupBy)} · `}Average {formatValue(average, valueSuffix)}
                </span>
              )}
            </div>
          );
        })}
        {withoutData.length > 0 && <p className="self-end t-meta font-medium text-text-muted">No data: {withoutData.join(', ')}</p>}
      </div>
      )}
      <div role="img" aria-label={summary}>
        <ResponsiveContainer width="100%" height={compact ? COMPACT_CHART_HEIGHT : CHART_HEIGHT}>
          <ComposedChart data={points} margin={{ top: 10, right: isMobile ? 18 : 24, left: isMobile ? 0 : 4, bottom: 0 }} barGap={4} barCategoryGap={drawn.length === 1 ? '28%' : '20%'}>
            <defs>
              {banded && BANDS.map((b) => (
                <linearGradient key={b.key} id={`trend-band-${b.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={b.top} />
                  <stop offset="100%" stopColor={b.base} />
                </linearGradient>
              ))}
              {series.map((s) => (chartType === 'bar' ? (
                // Bars fade a little toward the base, so a month of tall bars reads light rather than as a solid wall.
                <linearGradient key={s.key} id={`trend-bar-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.95} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0.55} />
                </linearGradient>
              ) : (
                <linearGradient key={s.key} id={`trend-fill-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                </linearGradient>
              )))}
            </defs>
            <XAxis
              dataKey="bucket"
              tickLine={false}
              axisLine={false}
              interval={0}
              tickMargin={8}
              tickFormatter={(bucket: unknown) => (labelled.has(String(bucket)) ? trendAxisLabel(String(bucket), groupBy) : '')}
              tick={{ fill: 'var(--color-text-muted)', fontSize: 12, fontWeight: 600 }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--color-text-muted)', fontSize: 12, fontWeight: 600 }}
              width={isMobile ? 44 : 48}
              domain={yDomain}
              tickFormatter={(v: unknown) => `${v}${valueSuffix}`}
            />
            {showGoodLine && !banded && (
              <ReferenceLine
                y={GOOD_LINE}
                stroke="var(--color-success)"
                strokeWidth={1.5}
                strokeOpacity={0.45}
                // Behind the bars, above the hover band; on an area chart it keeps its usual place over the fill.
                zIndex={chartType === 'bar' ? 250 : undefined}
                label={goodLabelInside ? { value: 'Good', position: 'insideTopRight', fill: 'var(--color-success)', fontSize: 12, fontWeight: 700 } : undefined}
              />
            )}
            <Tooltip
              content={<ChartTooltip valueSuffix={valueSuffix} formatLabel={formatLabel} points={points} series={series} />}
              // Bars show the tapped one by its own shade; a hover band or line would draw across it.
              cursor={chartType === 'bar' ? false : { stroke: 'var(--color-border-hover)', strokeWidth: 1 }}
              isAnimationActive={false}
            />
            {drawn.map((s) => (chartType === 'bar' ? (
              <Bar
                // One stable bar layer when picking, so switching series morphs the heights instead of regrowing from zero.
                key={pickable ? 'picked' : s.key}
                dataKey={s.key}
                name={s.label}
                fill={`url(#trend-bar-${s.key})`}
                activeBar={banded ? { fillOpacity: 0.75 } : { fill: s.color }}
                radius={[6, 6, 0, 0]}
                maxBarSize={36}
                animationDuration={450}
                animationEasing="ease-out"
              >
                {banded && points.map((row, j) => <Cell key={j} fill={bandFill(numberAt(row, s.key))} />)}
              </Bar>
            ) : (
              <Area
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={s.color}
                strokeWidth={2.25}
                strokeLinecap="round"
                fill={single && !compact ? `url(#trend-fill-${s.key})` : 'none'}
                // Gaps stay open and every real figure gets a dot, so a day with nothing due never reads as a score.
                dot={{ r: 2.5, fill: s.color, fillOpacity: 1, strokeWidth: 0 }}
                connectNulls={false}
                activeDot={{ r: 5.5, fill: s.color, stroke: 'var(--color-surface)', strokeWidth: 2 }}
                animationDuration={600}
              />
            )))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {!compact && ((showGoodLine && !legendOnly) || trimNote) && (
        <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 px-1', !(showGoodLine && !legendOnly) && 'max-sm:hidden')}>
          {showGoodLine && !legendOnly && (banded ? <BandKey /> : <GoodKey />)}
          {trimNote && <p className="t-meta text-text-muted max-sm:hidden">{trimNote}</p>}
        </div>
      )}

      <table className="sr-only">
        <caption>Trend data</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            {series.map((s) => (
              <th key={s.key} scope="col">{s.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {points.map((row) => (
            <tr key={String(row.bucket)}>
              <th scope="row">{formatLabel(String(row.bucket))}</th>
              {series.map((s) => (
                <td key={s.key}>{formatValue(row[s.key] as number | null | undefined, valueSuffix)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default ReportTrendChart;
