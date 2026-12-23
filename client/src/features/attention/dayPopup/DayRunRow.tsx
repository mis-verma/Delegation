import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ChecklistInstance } from '../../../api/checklistInstances';
import { useCanOpen } from '../../owner/useReadOnlyViewer';
import { runFactsOf } from './dayRuns';

const ROW = 'flex min-h-14 items-center gap-3 px-3 py-2';

/** One person's or store's copy of a checklist that many fill on the same day. */
export const DayRunRow = ({ run, name, now }: { run: ChecklistInstance; name: string; now: number }) => {
  const canOpen = useCanOpen();
  const { counts, filled, short, timingTone } = runFactsOf(run, now);
  const total = run.items.length;
  const done = total - counts.blank;
  const missed = timingTone === 'missed';
  const href = `/checklists/${run.id}`;
  const body = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="line-clamp-2 t-card font-display font-semibold leading-snug text-text">{name}</span>
        <span className={cn('t-meta font-medium leading-snug', timingTone === 'late' ? 'text-late' : missed ? 'text-vivid-red-text' : 'text-text-muted')}>{short}</span>
      </span>
      <span className="flex w-14 shrink-0 flex-col items-end gap-1">
        <span className={cn('t-meta font-display font-bold tabular-nums', filled ? 'text-vivid-green-text' : missed ? 'text-vivid-red-text' : 'text-text-secondary')}>{done}/{total}</span>
        <span className="h-1 w-full overflow-hidden rounded-full bg-border/60" aria-hidden="true">
          <span className={cn('block h-full rounded-full', filled ? 'bg-vivid-green' : missed ? 'bg-vivid-red' : 'bg-primary-500')} style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
        </span>
      </span>
    </>
  );
  return canOpen(href) ? (
    <li>
      <Link to={href} viewTransition className={cn(ROW, 'outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40')}>
        {body}
        <ChevronRight size={16} className="shrink-0 text-text-light" aria-hidden="true" />
      </Link>
    </li>
  ) : <li className={ROW}>{body}</li>;
};
