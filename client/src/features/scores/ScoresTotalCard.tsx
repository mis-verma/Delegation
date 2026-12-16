import { cn } from '@/lib/utils';
import { CalendarClock } from 'lucide-react';
import { IconChip, PANEL_CLASS, Skeleton } from '../../components';
import { DeltaBadge } from '../../components/deltaBadge/DeltaBadge';
import { ScoreToneChip } from '../dashboard/ScoreToneChip';
import { CARD_PAD } from './controlStyles';
import type { ExplorerRow } from '../../api/scores';
import type { Delta } from '../../lib/percent';
import { SCORE_LABEL, type ScoreModule } from '../../lib/scoreLabels';
import { HowCalculated } from './HowCalculated';
import { ModuleBlock } from './ModuleBlock';
import { CountsLine, ScorePct } from './ScorePct';

interface ScoresTotalCardProps {
  total: ExplorerRow;
  modules: readonly ScoreModule[];
  title: string;
  capped: boolean;
  /** vs. the same span of time, one period earlier. Null while it's still loading or there's nothing to compare to. */
  overallDelta?: Delta | null;
}

export const ScoresTotalCard = ({ total, modules, title, capped, overallDelta }: ScoresTotalCardProps) => (
  // Phones use ScoresMobileTotals instead; this full card is for sm and up.
  <section aria-label={`${title}, totals`} className={cn(PANEL_CLASS, '@container hidden flex-col gap-4 sm:flex', CARD_PAD)}>
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 className="t-section font-display font-bold text-text line-clamp-2">{title}</h2>
        {capped && <p className="t-meta text-text-muted">Counted up to today</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end">
        <span className="flex items-center gap-2">
          <span className="t-stat font-display"><ScorePct value={total.overall} strong /></span>
          <DeltaBadge delta={overallDelta ?? null} />
        </span>
        <ScoreToneChip value={total.overall} className="my-1" />
        <span className="flex items-center gap-0.5 t-meta text-text-muted">
          {SCORE_LABEL.overall}
          <HowCalculated figure="overall" />
        </span>
      </div>
    </div>
    <div className={cn('grid grid-cols-1 gap-3', modules.length > 1 && '@[50rem]:grid-cols-3')}>
      {modules.map((m) => (
        <ModuleBlock
          key={m}
          module={m}
          block={total[m]}
          headerRight={<IconChip icon={CalendarClock} tone="bg-primary-600" label={`${total[m].due} due`} labelClassName="tabular-nums" />}
          counts={<CountsLine done={total[m].done} late={total[m].late} notDone={total[m].notDone} open={total[m].open} />}
        />
      ))}
    </div>
  </section>
);

export const ScoresTotalSkeleton = () => (
  <div className={cn(PANEL_CLASS, 'flex flex-col gap-4', CARD_PAD)} role="status" aria-label="Loading the totals">
    <Skeleton className="h-10 w-2/3 rounded-lg" />
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      {[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-lg" />)}
    </div>
  </div>
);
