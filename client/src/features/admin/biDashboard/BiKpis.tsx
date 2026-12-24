import type { ReactNode } from 'react';
import { ChevronRight, Gauge } from 'lucide-react';
import type { ExplorerBlock, ExplorerRow } from '../../../api/scores';
import { InlineError, Skeleton } from '../../../components';
import { STAT_PHONE_CENTER, STAT_ROW_PHONE_CENTER } from '../../../components/statSurface';
import { MODULE_LABEL, SCORE_LABEL, type ScoreModule } from '../../../lib/scoreLabels';
import { useStatCountFormat } from '../../../lib/statCount';
import { cn } from '@/lib/utils';
import { formatPercent } from '../analytics/analyticsDisplay';
import { delta, MODULE_COLOR, MODULES, OVERALL_COLOR, outcomeOf, scoreTone, type BiModule } from './biDashboardData';
import { BiNumber } from './BiFigure';
import { ScoreRing } from './BiRing';
import { DeltaPill } from './BiPill';

interface KpiTile {
  key: string;
  label: string;
  score: number | null | undefined;
  previous: number | null | undefined;
  detail: ReactNode;
  color: string;
  lead?: boolean;
  onPick?: () => void;
}

const TILE = 'flex min-w-0 flex-col gap-2 rounded-2xl border p-3 text-left sm:p-4';
const TILE_PLAIN = 'border-border bg-surface';
const TILE_LEAD = 'border-primary-500/25 bg-primary-500/5 dark:bg-primary-500/10';
const TILE_PICK =
  'group cursor-pointer outline-none transition-[border-color,background-color,transform] duration-200 ease-out hover:border-primary-400/60 hover:bg-surface-hover/60 active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-primary-500 motion-reduce:transition-none motion-reduce:active:scale-100';

const Kpi = ({ label, score, previous, detail, color, lead, onPick }: KpiTile) => {
  const body = (
    <>
      <div className={cn('flex items-center gap-1.5', STAT_ROW_PHONE_CENTER)}>
        {lead ? <Gauge className="size-4 shrink-0 text-primary-700 dark:text-primary-300" aria-hidden /> : <span className="size-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />}
        <span className="t-meta flex-1 font-display font-semibold text-text-secondary">{label}</span>
        {onPick && <ChevronRight className="hidden size-4 shrink-0 text-text-light transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-text-muted sm:block motion-reduce:transition-none" aria-hidden />}
      </div>
      <div className="flex items-center justify-between gap-3 max-sm:flex-col-reverse max-sm:justify-center">
        <div className={cn('flex min-w-0 flex-col gap-1.5 max-sm:items-center', STAT_ROW_PHONE_CENTER)}>
          {score == null
            ? <span className="t-stat font-display font-bold leading-none text-text-muted">No data</span>
            : <BiNumber value={formatPercent(score)} tone={scoreTone(score)} />}
          <DeltaPill delta={delta(score, previous)} />
        </div>
        <ScoreRing score={score} color={color} size={52} thickness={7} label={`${label}: ${formatPercent(score)}`} />
      </div>
      <span className="t-meta text-text-muted">{score == null ? 'Nothing due in this period' : detail}</span>
    </>
  );
  const surface = cn(TILE, STAT_PHONE_CENTER, lead ? TILE_LEAD : TILE_PLAIN);
  if (!onPick) return <div className={surface}>{body}</div>;
  return (
    <button type="button" onClick={onPick} aria-label={`${label}: show only ${label.toLowerCase()}`} className={cn(surface, TILE_PICK)}>
      {body}
    </button>
  );
};

type Count = (n: number) => string;

const Figure = ({ label, value }: { label: string; value: number | null }) => (
  <span className="whitespace-nowrap">{label} <span className="font-semibold text-text">{value == null ? '-' : formatPercent(value)}</span></span>
);

/** Every module together: the overall score leads, each module's tile narrows the page to it. */
const allTiles = (current: ExplorerRow, previous: ExplorerRow | undefined, count: Count, onModule: (m: BiModule) => void): KpiTile[] => [
  { key: 'overall', label: SCORE_LABEL.overall, score: current.overall, previous: previous?.overall, detail: `${count(current.totalDue)} items due`, color: OVERALL_COLOR, lead: true },
  ...MODULES.map((m) => ({
    key: m,
    label: MODULE_LABEL[m],
    score: current[m].score,
    previous: previous?.[m].score,
    detail: (
      <span className="flex flex-wrap gap-x-3 max-sm:justify-center">
        <Figure label={SCORE_LABEL.completion} value={current[m].completion} />
        <Figure label={SCORE_LABEL.compliance} value={current[m].compliance} />
      </span>
    ),
    color: MODULE_COLOR[m],
    onPick: () => onModule(m),
  })),
];

const COMPLIANCE_DETAIL: Record<ScoreModule, string> = {
  checklist: 'Checked answers that were right',
  ticket: 'Finished on time, out of all due',
  delegation: 'Finished on time, out of all due',
};

/** One module on its own: its score, then how much got done, done right and done on time. */
const moduleTiles = (m: ScoreModule, now: ExplorerBlock, before: ExplorerBlock | undefined, count: Count): KpiTile[] => [
  { key: 'score', label: `${MODULE_LABEL[m]} score`, score: now.score, previous: before?.score, detail: `${count(now.due)} due in the period`, color: MODULE_COLOR[m], lead: true },
  { key: 'completion', label: SCORE_LABEL.completion, score: now.completion, previous: before?.completion, detail: `${count(now.done)} done, ${count(now.notDone)} not done`, color: MODULE_COLOR[m] },
  { key: 'compliance', label: SCORE_LABEL.compliance, score: now.compliance, previous: before?.compliance, detail: COMPLIANCE_DETAIL[m], color: MODULE_COLOR[m] },
  { key: 'onTime', label: SCORE_LABEL.onTime, score: now.onTimeOfFinishedPct, previous: before?.onTimeOfFinishedPct, detail: `${count(outcomeOf(now).onTime)} on time, ${count(now.late)} late`, color: MODULE_COLOR[m] },
];

interface BiKpisProps {
  current?: ExplorerRow;
  previous?: ExplorerRow;
  module: BiModule;
  onModule: (module: BiModule) => void;
  loading: boolean;
  updating?: boolean;
  error: boolean;
  onRetry: () => void;
}

export const BiKpis = ({ current, previous, module, onModule, loading, updating, error, onRetry }: BiKpisProps) => {
  const count = useStatCountFormat();
  if (loading) {
    return (
      <div className="grid grid-cols-2 gap-3 @4xl:grid-cols-4" role="status" aria-label="Loading the scores">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}
      </div>
    );
  }
  if (error || !current) return <InlineError message="The scores did not load." onRetry={onRetry} />;
  const tiles = module === 'all' ? allTiles(current, previous, count, onModule) : moduleTiles(module, current[module], previous?.[module], count);
  return (
    <div className={cn('grid grid-cols-2 gap-3 transition-opacity duration-200 @4xl:grid-cols-4', updating && 'opacity-60')} aria-busy={updating || undefined}>
      {tiles.map(({ key, ...tile }) => <Kpi key={key} {...tile} />)}
    </div>
  );
};
