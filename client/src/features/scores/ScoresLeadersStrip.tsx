import { AlertTriangle, ArrowDown, Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ExplorerRow, ExplorerView } from '../../api/scores';
import { ScorePct } from './ScorePct';
import { GOOD_FROM } from '../../lib/scoreBands';
import { drillTargets } from './scoresDisplay';

interface ScoresLeadersStripProps {
  rows: readonly ExplorerRow[];
  onDrill: (row: ExplorerRow, nextView: ExplorerView) => void;
}

type Tone = 'success' | 'danger' | 'neutral';

const SOLID: Record<Tone, string> = { success: 'bg-success-strong', danger: 'bg-alert', neutral: 'bg-text-muted' };
const ENTRY = 'flex min-w-0 items-center gap-3 rounded-xl border border-border/60 p-3 text-left';

const Entry = ({ icon: Icon, tone, label, row, onDrill }: { icon: typeof Trophy; tone: Tone; label: string; row: ExplorerRow; onDrill: (row: ExplorerRow, nextView: ExplorerView) => void }) => {
  const target = drillTargets(row)[0];
  const body = (
    <>
      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg text-white', SOLID[tone])} aria-hidden="true"><Icon size={16} strokeWidth={2.25} /></span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="t-meta text-text-muted">{label}</span>
        <span className="line-clamp-2 t-card font-display font-semibold leading-snug text-text">{row.name}</span>
      </span>
      <span className="t-card font-display"><ScorePct value={row.overall} strong /></span>
    </>
  );
  if (!target) return <div className={ENTRY}>{body}</div>;
  return (
    <button
      type="button"
      onClick={() => onDrill(row, target.view)}
      className={cn(ENTRY, 'cursor-pointer outline-none transition-colors duration-150 hover:border-border-hover hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40')}
    >
      {body}
    </button>
  );
};

/**
 * Turns the org-wide department table into a "what's good, what needs attention" story, the way
 * DepartmentStanding does for a department head looking at their own department — but a head's
 * "your department" framing doesn't fit someone who oversees every department. This has no query of
 * its own: it just highlights the top and bottom of the rows the page already fetched.
 */
export const ScoresLeadersStrip = ({ rows, onDrill }: ScoresLeadersStripProps) => {
  const ranked = rows.filter((r) => r.rankable && r.overall !== null);
  if (ranked.length < 2) return null;
  const sorted = [...ranked].sort((a, b) => (b.overall ?? 0) - (a.overall ?? 0));
  const top = sorted[0];
  const bottom = sorted[sorted.length - 1];
  if (top.id === bottom.id) return null;
  // The lowest of a strong set is not a problem, so it only turns red below the good band.
  const lowIsWeak = (bottom.overall ?? 0) < GOOD_FROM;

  return (
    <section aria-label="Highest and lowest scores" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <Entry icon={Trophy} tone="success" label="Highest score" row={top} onDrill={onDrill} />
      <Entry icon={lowIsWeak ? AlertTriangle : ArrowDown} tone={lowIsWeak ? 'danger' : 'neutral'} label={lowIsWeak ? 'Needs attention' : 'Lowest score'} row={bottom} onDrill={onDrill} />
    </section>
  );
};
