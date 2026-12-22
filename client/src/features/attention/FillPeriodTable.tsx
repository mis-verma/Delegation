import { cn } from '@/lib/utils';
import { Skeleton } from '../../components';
import type { ExplorerRow } from '../../api/scores';
import { FillCountCell } from '../checklist/instance/FillCountCell';
import { formatWholePct } from '../../lib/percent';
import { COMPLIANCE_HELP, COUNT_CELL_CLASS, COUNT_HEAD_CLASS, fillTone } from '../checklist/instance/fillCount';
import { LevelAvatar } from './AttentionParts';

interface FillPeriodTableProps {
  rows: ExplorerRow[];
  loading: boolean;
  onOpen: (userId: string) => void;
}

// Year and All views: one line per person with their totals for the whole range. There are no day
// columns, because a range that long has too many days to show side by side.
export const FillPeriodTable = ({ rows, loading, onOpen }: FillPeriodTableProps) => (
  <div className="max-h-[min(72svh,56rem)] overflow-auto overscroll-x-contain rounded-2xl border border-border/60 bg-surface custom-scrollbar">
    <table className="w-full min-w-[30rem] border-collapse">
      <caption className="sr-only">Checklist fill by person for this period</caption>
      <thead>
        <tr>
          <th scope="col" className="sticky left-0 top-0 z-30 border-b border-border/60 bg-surface px-3 py-2 text-left t-meta font-display font-semibold text-text-secondary">Person</th>
          <th scope="col" className={cn(COUNT_HEAD_CLASS, 'sticky top-0 z-20 border-b border-border/60 bg-surface')}>Completion</th>
          <th scope="col" className={cn(COUNT_HEAD_CLASS, 'sticky top-0 z-20 border-b border-border/60 bg-surface')}>Missed</th>
          <th scope="col" className={cn(COUNT_HEAD_CLASS, 'sticky top-0 z-20 border-l border-b border-border/60 bg-surface')} title={COMPLIANCE_HELP}>Compliance</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border/60">
        {loading && rows.length === 0
          ? [0, 1, 2, 3, 4].map((i) => (
            <tr key={i}>
              <td className="px-3 py-2" colSpan={4}><Skeleton className="h-10 w-full rounded-lg" /></td>
            </tr>
          ))
          : rows.map((r) => {
            const c = r.checklist;
            const compliance = c.compliance;
            return (
              <tr key={r.id} className="group transition-colors duration-150 hover:bg-surface-hover/40">
                <th scope="row" className="sticky left-0 z-10 bg-surface px-2 py-1.5 text-left font-normal transition-colors duration-150 group-hover:bg-surface-hover">
                  <button
                    type="button"
                    onClick={() => onOpen(r.id)}
                    className="flex min-h-11 w-28 sm:w-56 cursor-pointer items-center gap-2 rounded-lg px-1 text-left outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40"
                  >
                    <span className="hidden sm:contents">
                      <LevelAvatar name={r.name} src={null} level={null} size="sm" />
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="line-clamp-2 break-words leading-snug t-card font-display font-semibold text-text">{r.name}</span>
                      {r.departmentName && <span className="line-clamp-1 t-meta text-text-muted">{r.departmentName}</span>}
                    </span>
                  </button>
                </th>
                <td className={cn(COUNT_CELL_CLASS, 'p-0')}>
                  <FillCountCell done={c.done} due={c.due} pct={c.completion} emptyTitle="Nothing was due to this person in this period" />
                </td>
                <td className={COUNT_CELL_CLASS}>
                  <span className={cn('t-card font-display font-semibold tabular-nums', c.notDone > 0 ? 'text-vivid-red-text' : 'text-text-light')}>{c.notDone}</span>
                </td>
                <td className={cn(COUNT_CELL_CLASS, 'border-l border-border/60')}>
                  {compliance == null
                    ? <span className="t-card font-display font-semibold text-text-light">-</span>
                    : <span className={cn('t-card font-display font-bold tabular-nums', fillTone(compliance).text)}>{formatWholePct(compliance)}</span>}
                </td>
              </tr>
            );
          })}
      </tbody>
    </table>
  </div>
);
