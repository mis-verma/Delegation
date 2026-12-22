import { ClipboardCheck, ClipboardList, TicketCheck, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PANEL_CLASS, Skeleton, SlidingTabs, type SlidingTabOption } from '../../components';
import { DeltaBadge } from '../../components/deltaBadge/DeltaBadge';
import { ScoreToneChip } from '../dashboard/ScoreToneChip';
import { MODULE_COLOR } from '../admin/biDashboard/biDashboardData';
import type { ExplorerRow } from '../../api/scores';
import type { Delta } from '../../lib/percent';
import { MODULE_LABEL, SCORE_LABEL, complianceLabel, type ScoreModule } from '../../lib/scoreLabels';
import { CARD_PAD } from './controlStyles';
import { HowCalculated, ModuleHowCalculated } from './HowCalculated';
import { CountsLine, ScorePct } from './ScorePct';
import { barTone } from './scoresDisplay';

/** Whose numbers the card shows: everyone the viewer can see, or only their own work. */
export type ScoresWho = 'overall' | 'mine';

const MODULE_ICON: Record<ScoreModule, LucideIcon> = { checklist: ClipboardCheck, ticket: TicketCheck, delegation: ClipboardList };
const COLS: Record<number, string> = { 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3' };

/** One module: how much was done is the figure that leads, and the other two read as plain facts under it. */
const ModuleSummary = ({ module, row }: { module: ScoreModule; row: ExplorerRow }) => {
  const block = row[module];
  const Icon = MODULE_ICON[module];
  const width = block.completion === null ? 0 : Math.max(2, Math.min(100, block.completion));
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-border/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-2 t-card font-display font-bold text-text">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: MODULE_COLOR[module] }} aria-hidden="true"><Icon size={16} strokeWidth={2.25} /></span>
          {MODULE_LABEL[module]}
          <ModuleHowCalculated module={module} />
        </h3>
        <span className="flex items-baseline gap-1.5">
          <span className="t-stat font-display"><ScorePct value={block.completion} strong /></span>
          <span className="t-meta text-text-muted">done</span>
        </span>
      </div>
      <span className="h-1.5 w-full overflow-hidden rounded-full bg-surface-hover" aria-hidden="true">
        <span className={cn('block h-full rounded-full transition-[width] duration-500 ease-out', barTone(block.completion))} style={{ width: `${width}%` }} />
      </span>
      <CountsLine done={block.done} late={block.late} notDone={block.notDone} open={block.open} />
      <dl className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border/60 pt-2 t-meta">
        {[
          { label: complianceLabel(module), value: block.compliance },
          { label: SCORE_LABEL.onTime, value: block.onTimeOfFinishedPct },
        ].map((f) => (
          <div key={f.label} className="flex items-baseline gap-1.5">
            <dt className="text-text-muted">{f.label}</dt>
            <dd><ScorePct value={f.value} strong /></dd>
          </div>
        ))}
      </dl>
    </div>
  );
};

const listWords = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`);

interface ScoresTotalCardProps {
  /** Undefined while it loads, null when there is nothing to show. */
  total: ExplorerRow | null | undefined;
  modules: readonly ScoreModule[];
  title: string;
  capped: boolean;
  notes: readonly string[];
  who: ScoresWho;
  whoOptions: readonly SlidingTabOption<ScoresWho>[];
  onWho: (next: ScoresWho) => void;
  /** vs. the same span of time, one period earlier. Null while it's still loading or there's nothing to compare to. */
  overallDelta?: Delta | null;
}

/** The score, then one box per module. Phones and desktops read the same card; the boxes only stack. */
export const ScoresTotalCard = ({ total, modules, title, capped, notes, who, whoOptions, onWho, overallDelta }: ScoresTotalCardProps) => {
  const active = total ? modules.filter((m) => total[m].due > 0) : [];
  // Modules with nothing due fold into one line instead of each taking a box to say so.
  const idle = total ? modules.filter((m) => total[m].due === 0) : [];
  const nothing = active.length === 0;
  return (
    <section aria-label={`${title}, totals`} className={cn(PANEL_CLASS, 'flex flex-col gap-3', CARD_PAD)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="t-section font-display font-bold text-text line-clamp-2">{title}</h2>
            <span className="flex items-center gap-1 t-meta text-text-muted">
              {SCORE_LABEL.overall}{capped && ', up to today'}
              <HowCalculated figure="overall" notes={notes} />
            </span>
          </div>
          <span className="flex items-center gap-2">
            <span className="t-stat font-display"><ScorePct value={total?.overall ?? null} strong /></span>
            <ScoreToneChip value={total?.overall ?? null} />
            <DeltaBadge delta={overallDelta ?? null} />
          </span>
        </div>
        <SlidingTabs label="Whose scores to show" value={who} options={whoOptions} onChange={onWho} size="sm" fill="phone" className="w-full sm:w-fit" />
      </div>
      {total === undefined ? (
        <Skeleton className="h-32 rounded-xl" />
      ) : (
        <>
          {!nothing && <div className={cn('grid grid-cols-1 gap-3', COLS[active.length])}>{total && active.map((m) => <ModuleSummary key={m} module={m} row={total} />)}</div>}
          {(nothing || idle.length > 0) && (
            <p className="t-meta text-text-muted">
              {nothing ? (who === 'mine' ? 'Nothing of yours was due in this period.' : 'Nothing was due in this period.') : `No ${listWords(idle.map((m) => MODULE_LABEL[m].toLowerCase()))} due in this period.`}
            </p>
          )}
        </>
      )}
    </section>
  );
};

export const ScoresTotalSkeleton = () => (
  <div className={cn(PANEL_CLASS, 'flex flex-col gap-4', CARD_PAD)} role="status" aria-label="Loading the totals">
    <Skeleton className="h-10 w-2/3 rounded-lg" />
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
      {[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 rounded-xl" />)}
    </div>
  </div>
);
