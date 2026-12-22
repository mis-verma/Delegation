import { AlertTriangle, ArrowDown, Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IconChip } from '../../components';
import type { ExplorerRow, ExplorerView } from '../../api/scores';
import { ScorePct } from './ScorePct';
import { GOOD_FROM } from '../../lib/scoreBands';
import { drillTargets } from './scoresDisplay';

interface ScoresLeadersStripProps {
  rows: readonly ExplorerRow[];
  onDrill: (row: ExplorerRow, nextView: ExplorerView) => void;
}

type Tone = 'success' | 'danger' | 'neutral';

const SOLID: Record<Tone, string> = { success: 'bg-vivid-green', danger: 'bg-vivid-red', neutral: 'bg-text-muted' };
const TEXT: Record<Tone, string> = { success: 'text-vivid-green-text', danger: 'text-vivid-red-text', neutral: 'text-text-secondary' };
const EDGE: Record<Tone, string> = { success: 'border-vivid-green/40', danger: 'border-vivid-red/40', neutral: 'border-border' };

const Entry = ({ icon: Icon, tone, label, row, onDrill }: { icon: typeof Trophy; tone: Tone; label: string; row: ExplorerRow; onDrill: (row: ExplorerRow, nextView: ExplorerView) => void }) => {
  const target = drillTargets(row)[0];
  const badge = <IconChip icon={Icon} tone={SOLID[tone]} label={label} labelClassName={cn(TEXT[tone], 'shrink-0')} className="w-fit" />;
  const body = (
    <span className="flex min-w-0 flex-1 flex-col items-start gap-1 text-left">
      {badge}
      <span className="block line-clamp-2 t-card font-display font-bold leading-snug text-text">{row.name}</span>
      <ScorePct value={row.overall} strong />
    </span>
  );
  if (!target) {
    return <div className={cn('flex min-w-0 flex-1 items-start gap-3 rounded-xl border p-3', EDGE[tone])}>{body}</div>;
  }
  return (
    <button
      type="button"
      onClick={() => onDrill(row, target.view)}
      className={cn('flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-xl border p-3 text-left outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40', EDGE[tone])}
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
    <section aria-label="Highest and lowest scores" className="flex flex-col gap-2 border-b border-border/60 pb-4 sm:flex-row">
      <Entry icon={Trophy} tone="success" label="Leading" row={top} onDrill={onDrill} />
      <Entry icon={lowIsWeak ? AlertTriangle : ArrowDown} tone={lowIsWeak ? 'danger' : 'neutral'} label={lowIsWeak ? 'Needs attention' : 'Lowest score'} row={bottom} onDrill={onDrill} />
    </section>
  );
};
