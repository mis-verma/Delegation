import { useId, useState, type ReactNode } from 'react';
import { CalendarClock, CheckCheck, CircleDashed, ClipboardCheck, ClipboardList, Clock3, TicketCheck, XCircle, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IconChip, PANEL_CLASS, Skeleton, SlidingTabs, type SlidingTabOption } from '../../components';
import { DeltaBadge } from '../../components/deltaBadge/DeltaBadge';
import { TOGGLE_TRACK, TogglePill } from '../../components/slidingTabs/toggleStyle';
import { ScoreToneChip } from '../dashboard/ScoreToneChip';
import type { ExplorerRow } from '../../api/scores';
import { GOOD_FROM } from '../../lib/scoreBands';
import type { Delta } from '../../lib/percent';
import { MODULE_LABEL, SCORE_LABEL, complianceLabel, type ScoreModule } from '../../lib/scoreLabels';
import { CARD_PAD } from './controlStyles';
import { HowCalculated, ModuleHowCalculated } from './HowCalculated';
import { ScorePct } from './ScorePct';

/** Whose numbers the phone view shows: everyone the viewer can see, or only their own work. */
export type ScoresWho = 'overall' | 'mine';

const TAB_ICON: Record<ScoreModule, LucideIcon> = { checklist: ClipboardCheck, ticket: TicketCheck, delegation: ClipboardList };
// The tabs read like the bottom bar, so Delegation stays singular here.
const TAB_LABEL: Record<ScoreModule, string> = { checklist: 'Checklists', ticket: 'Tickets', delegation: 'Delegation' };
const TAB_COLS: Record<number, string> = { 2: 'grid-cols-2', 3: 'grid-cols-3' };

// Two bands on phones: at or above the Good line is emerald, anything under it is red.
const BAR_TONE = { good: 'bg-success', low: 'bg-danger', none: 'bg-border-hover' } as const;
const barBand = (value: number | null): keyof typeof BAR_TONE => (value === null ? 'none' : value >= GOOD_FROM ? 'good' : 'low');

// The status grid, in reading order. Each cell reads its count off the module block.
const STATUS_CELLS = [
  { key: 'done', label: 'Done', icon: CheckCheck, tone: 'text-success' },
  { key: 'late', label: 'Late', icon: Clock3, tone: 'text-warning' },
  { key: 'notDone', label: 'Not done', icon: XCircle, tone: 'text-danger' },
] as const;

// Every tab keeps this body height, so an empty module never moves the cards below it.
const BODY_MIN_H = 'min-h-[16.5rem]';

const EMPTY_TEXT: Record<ScoresWho, string> = { overall: 'Nothing due in this period', mine: 'Nothing of yours due in this period' };

type BodyState = 'loading' | 'empty' | 'figures';

interface ScoresMobileTotalsProps {
  /** The row for the chosen scope. Undefined while it loads, null when there is nothing to show. */
  row: ExplorerRow | null | undefined;
  modules: readonly ScoreModule[];
  title: string;
  capped: boolean;
  who: ScoresWho;
  whoOptions?: readonly SlidingTabOption<ScoresWho>[];
  onWho?: (next: ScoresWho) => void;
  /** vs. the same span of time, one period earlier. Null while it's still loading or there's nothing to compare to. */
  overallDelta?: Delta | null;
}

const MetricRows = ({ module, row }: { module: ScoreModule; row: ExplorerRow }) => {
  const b = row[module];
  const items = [
    { key: 'completion', label: SCORE_LABEL.completion, value: b.completion },
    { key: 'compliance', label: complianceLabel(module), value: b.compliance },
    { key: 'onTime', label: SCORE_LABEL.onTime, value: b.onTimeOfFinishedPct },
  ] as const;
  return (
    <dl className="flex flex-col divide-y divide-border/60 rounded-lg border border-border/60">
      {items.map((f) => (
        <div key={f.key} className="flex min-h-12 items-center gap-3 px-3 py-2">
          <dt className="flex min-w-0 flex-1 items-center gap-1 t-card text-text-secondary">
            <span className="truncate">{f.label}</span>
          </dt>
          <dd className="flex shrink-0 items-center gap-3">
            <span className="t-card font-display"><ScorePct value={f.value} strong /></span>
            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-hover" aria-hidden="true">
              <span
                className={cn('block h-full rounded-full transition-[width] duration-500 ease-out', BAR_TONE[barBand(f.value)])}
                style={{ width: `${f.value === null ? 0 : Math.max(4, Math.min(100, f.value))}%` }}
              />
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
};

const StatusGrid = ({ module, row }: { module: ScoreModule; row: ExplorerRow }) => {
  const b = row[module];
  return (
    <>
      <dl className="grid grid-cols-3 divide-x divide-border/60 rounded-lg border border-border/60">
        {STATUS_CELLS.map(({ key, label, icon: Icon, tone }) => (
          <div key={key} className="flex flex-col-reverse items-center gap-0.5 px-2 py-2">
            <dt className="t-meta text-text-muted">{label}</dt>
            <dd className="flex items-center gap-1.5 t-card font-display font-bold tabular-nums text-text">
              <Icon className={cn('size-4 shrink-0', tone)} aria-hidden="true" />
              {b[key]}
            </dd>
          </div>
        ))}
      </dl>
      {b.open > 0 && (
        <p className="flex items-center gap-2 rounded-lg bg-surface-hover/60 px-3 py-2 t-meta text-text-muted">
          <CircleDashed className="size-4 shrink-0" aria-hidden="true" />
          <span className="tabular-nums">{b.open} open, not counted yet</span>
        </p>
      )}
    </>
  );
};

const ModuleCard = ({ module, row, who }: { module: ScoreModule; row: ExplorerRow | null | undefined; who: ScoresWho }) => {
  const due = row?.[module].due ?? 0;
  const state: BodyState = row === undefined ? 'loading' : due === 0 ? 'empty' : 'figures';
  // One renderer per body state instead of nested branches.
  const body: Record<BodyState, () => ReactNode> = {
    loading: () => <Skeleton className="flex-1 rounded-lg" />,
    empty: () => <p className="m-auto t-card text-text-muted">{EMPTY_TEXT[who]}</p>,
    figures: () => row && (
      <>
        <MetricRows module={module} row={row} />
        <StatusGrid module={module} row={row} />
      </>
    ),
  };
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border/60 p-3">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <h3 className="flex items-center gap-1 t-section font-display font-bold text-text">
          {MODULE_LABEL[module]}
          {due > 0 && <ModuleHowCalculated module={module} />}
        </h3>
        {row && <IconChip icon={CalendarClock} tone="bg-primary-600" label={`${due} due`} labelClassName="tabular-nums" />}
      </div>
      <div className={cn('flex flex-col gap-3', BODY_MIN_H)}>{body[state]()}</div>
    </div>
  );
};

/** Phone layout of the totals: scope switch, a pill tab per module, its figures in a boxed card, then the combined score. */
export const ScoresMobileTotals = ({ row, modules, title, capped, who, whoOptions, onWho, overallDelta }: ScoresMobileTotalsProps) => {
  const [picked, setPicked] = useState<ScoreModule>(modules[0]);
  const active = modules.includes(picked) ? picked : modules[0];
  const baseId = useId();
  const panelId = `${baseId}-panel`;
  const tabbed = modules.length > 1;

  return (
    <div className="flex flex-col gap-3 sm:hidden">
      {whoOptions && onWho && (
        <SlidingTabs label="Whose scores to show" value={who} options={whoOptions} onChange={onWho} size="sm" fill />
      )}

      <section aria-label={`${title}, by module`} className={cn(PANEL_CLASS, 'flex flex-col gap-3 p-3')}>
        {tabbed && (
          <div role="tablist" aria-label="Module" className={cn(TOGGLE_TRACK, 'grid w-full', TAB_COLS[modules.length])}>
            {modules.map((m) => {
              const b = row?.[m];
              const Icon = TAB_ICON[m];
              const selected = m === active;
              return (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  id={`${baseId}-${m}`}
                  aria-selected={selected}
                  aria-controls={panelId}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setPicked(m)}
                  className={cn(
                    'relative flex min-h-11 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 py-1 outline-none transition-colors duration-150 ease-out select-none touch-manipulation active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/60 [-webkit-tap-highlight-color:transparent]',
                    selected ? 'text-text' : 'text-text-muted hover:text-text',
                  )}
                >
                  {selected && <TogglePill id={`${baseId}-pill`} />}
                  <Icon className={cn('relative z-10 size-4 shrink-0', selected && 'text-primary-700 dark:text-primary-300')} strokeWidth={2.4} aria-hidden="true" />
                  <span className="relative z-10 flex min-w-0 flex-col leading-tight">
                    <span className="truncate t-meta font-display font-semibold">{TAB_LABEL[m]}</span>
                    <ScorePct
                      value={b && b.due > 0 ? b.completion : null}
                      strong={selected}
                      className={cn('t-meta font-display', !selected && 'text-text-muted')}
                    />
                  </span>
                </button>
              );
            })}
          </div>
        )}
        <div id={panelId} role={tabbed ? 'tabpanel' : undefined} aria-labelledby={tabbed ? `${baseId}-${active}` : undefined}>
          <ModuleCard module={active} row={row} who={who} />
        </div>
      </section>

      <section aria-label={`${title}, overall score`} className={cn(PANEL_CLASS, 'flex items-start justify-between gap-3', CARD_PAD)}>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="t-section font-display font-bold text-text line-clamp-2 leading-snug">{title}</h2>
          <p className="t-meta text-text-muted">
            {tabbed ? 'All modules combined' : MODULE_LABEL[modules[0]]}
            {capped && '. Counted up to today'}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="flex items-center gap-2">
            <span className="t-stat font-display"><ScorePct value={row?.overall ?? null} strong /></span>
            <DeltaBadge delta={overallDelta ?? null} />
          </span>
          <ScoreToneChip value={row?.overall} />
          <span className="flex items-center gap-0.5 t-meta text-text-muted">
            {SCORE_LABEL.overall}
            <HowCalculated figure="overall" />
          </span>
        </div>
      </section>
    </div>
  );
};
