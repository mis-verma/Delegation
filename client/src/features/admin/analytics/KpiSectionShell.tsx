import { SectionExport } from './ExportRegistry';
import { lazy, Suspense, useId } from 'react';
import { type Trend } from '../../dashboard';
import { FigureStrip } from '../../dashboard/FigureStrip';
import { figureToneOf } from '../../dashboard/scoreTone';
import { DeltaBadge } from '../../../components/deltaBadge/DeltaBadge';
import { InlineError, PANEL_CLASS, Skeleton } from '../../../components';
import { ApiError } from '../../../api/http';
import { exportTitle, type TableRows } from '../../../lib/exportTable';
import type { ScoreFigure, ScoreModule } from '../../../lib/scoreLabels';
import { CARD_PAD } from '../../scores/controlStyles';
import { HowCalculated } from '../../scores/HowCalculated';
import { defaultWindowLabel, describeLatestPeriod, NO_TREND, statCaption, trendBucketLabel, trendDelta, visibleTrendPoints } from './analyticsDisplay';
import type { ReportTrendChartProps } from './ReportTrendChart';

const ReportTrendChart = lazy(() => import('./ReportTrendChart'));

const ChartSkeleton = () => (
  <div className="flex h-[260px] items-end gap-2 px-2" role="status" aria-label="Loading the chart">
    {[45, 70, 55, 85, 40, 65, 50, 75, 60, 35, 80, 55].map((h, i) => (
      <Skeleton key={i} className="flex-1 rounded-t-md rounded-b-none" style={{ height: `${h}%` }} />
    ))}
  </div>
);

export interface KpiCardConfig {
  label: string;
  /** A shorter word for phones. */
  short?: string;
  value: string | number;
  raw?: number | null;
  unit?: '%' | 'hours';
  hasData: boolean;
  trend: Trend;
  lowerIsBetter?: boolean;
  caption?: string;
  noDataText?: string;
  href?: string;
  how?: { figure: ScoreFigure; module?: ScoreModule };
}

interface KpiSectionShellProps {
  title: string;
  /** For a section the tab above already names. */
  titleHidden?: boolean;
  isPending: boolean;
  isError: boolean;
  errorMessage: string;
  error?: unknown;
  onRetry?: () => void;
  cards: KpiCardConfig[];
  chart: ReportTrendChartProps;
  summaryRows?: { bucket: string }[];
  from?: string;
  to?: string;
  updating?: boolean;
}

const GROUP_WORD: Record<ReportTrendChartProps['groupBy'], string> = { day: 'Day', week: 'Week', month: 'Month', year: 'Year', none: 'Whole period' };

const UNIT_SUFFIX: Record<NonNullable<KpiCardConfig['unit']>, string> = { '%': ' %', hours: ' (hours)' };

const rawOf = (card: Pick<KpiCardConfig, 'value' | 'raw'>) => {
  if (card.raw !== undefined) return card.raw;
  return typeof card.value === 'number' ? card.value : null;
};

const exportNumber = (value: number | null | undefined, unit: KpiCardConfig['unit']) => {
  if (value == null || !Number.isFinite(value)) return null;
  return unit === 'hours' ? Math.round(value * 10) / 10 : Math.round(value);
};

export const KpiSectionShell = ({ title, titleHidden = false, isPending, isError, errorMessage, error, onRetry, cards, chart, summaryRows, from, to, updating = false }: KpiSectionShellProps) => {
  const headingId = useId();
  const badRequest = error instanceof ApiError && error.status === 400;
  const { label: periodCaption, isWholeRange } = describeLatestPeriod(summaryRows ?? (chart.data as { bucket: string }[]), chart.groupBy);

  const exportRows = () => {
    const figures: TableRows = cards.map((c) => {
      const showTrend = c.hasData && !isWholeRange && c.trend.label !== NO_TREND.label;
      return [`${c.label}${c.unit ? UNIT_SUFFIX[c.unit] : ''}`, c.hasData ? exportNumber(rawOf(c), c.unit) : null, c.caption ?? periodCaption, showTrend ? c.trend.label : ''];
    });
    const points = visibleTrendPoints(chart.data, chart.series.map((x) => x.key), chart.groupBy);
    const percent = chart.valueSuffix === '%';
    const trend: TableRows = points.flatMap((row) =>
      chart.series.map((x) => {
        const v = row[x.key];
        return [trendBucketLabel(String(row.bucket), chart.groupBy), x.label, typeof v === 'number' ? exportNumber(v, percent ? '%' : 'hours') : null];
      }),
    );
    const rows: TableRows = [
      ['Figure', 'Value', 'Covers', 'Change vs previous'],
      ...figures,
      [],
      [`Trend${percent ? ' (%)' : ''}`],
      ['Period', 'Line', 'Value'],
      ...trend,
    ];
    return { rows, count: figures.length + trend.length };
  };

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className={titleHidden ? 'sr-only' : 't-section font-display font-bold text-text'}>{title}</h2>
      <SectionExport
        disabled={isPending || isError}
        aria-label={`Export the ${title.toLowerCase()} figures`}
        filename={`overview-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`}
        sheetName={title}
        title={exportTitle({
          what: `Overview, ${title}`,
          from,
          to,
          period: from && to ? undefined : defaultWindowLabel(chart.groupBy),
          filters: { 'Grouped by': GROUP_WORD[chart.groupBy] },
        })}
        getRows={exportRows}
      />

      {isError ? (
        <InlineError message={badRequest ? error.message : errorMessage} onRetry={badRequest ? undefined : onRetry} />
      ) : (
        <div className="flex flex-col gap-3">
          <FigureStrip
            label={title}
            updating={updating}
            figures={cards.map(({ label, short, value, raw, unit, hasData, noDataText, caption, trend, lowerIsBetter, href, how }) => ({
              key: label,
              label,
              short,
              value: hasData ? rawOf({ value, raw }) : null,
              text: hasData && typeof value === 'string' ? value : undefined,
              tone: hasData && unit === '%' && !lowerIsBetter ? figureToneOf(rawOf({ value, raw })) : 'plain',
              change: isWholeRange ? undefined : <DeltaBadge delta={trendDelta(trend)} lowerIsBetter={lowerIsBetter} />,
              caption: isPending || !hasData ? statCaption({ isPending, isError, hasData, noDataText: noDataText ?? 'No data for this period' }) : (caption ?? periodCaption),
              hint: how ? <HowCalculated figure={how.figure} module={how.module} /> : undefined,
              to: href,
              loading: isPending,
            }))}
          />

          <div className={`${PANEL_CLASS} ${CARD_PAD}`}>
            {isPending ? (
              <ChartSkeleton />
            ) : (
              <Suspense fallback={<ChartSkeleton />}>
                <ReportTrendChart {...chart} />
              </Suspense>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
