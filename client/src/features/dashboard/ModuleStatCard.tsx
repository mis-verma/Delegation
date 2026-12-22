import { memo } from 'react';
import { CalendarClock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useStatCountFormat } from '../../lib/statCount';
import { Skeleton } from '../../components/skeleton';
import { STAT_FIGURE } from '../../components/statSurface';
import { ApprovalPills } from './ApprovalPills';
import { StatLink } from './StatLink';
import { useNewItems } from './newGiven';
import { NewChip } from './NewChip';
import { TONE } from './boardLook';
import type { RowTone } from './work/statsRegistry';
import type { BoardColumn, BoardRow } from './boardTypes';

// Each row is a small figure cell: label on top, count under it.
// Phones: one strip split by hairlines. From sm up: centred tiles, two per row.
const ROW_BASE = 'relative z-10 flex min-h-11 min-w-0 flex-col items-start justify-center gap-0.5 px-2 outline-none transition-colors duration-150 ease-out hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/50 active:scale-[0.985] first:pl-0 last:pr-0 sm:items-center sm:rounded-lg sm:bg-surface-hover/60 sm:px-1.5 sm:py-1.5 sm:text-center sm:first:pl-1.5 sm:last:pr-1.5 sm:pointer-fine:min-h-12';

// Short words keep every cell on one line.
const SHORT_LABEL: Partial<Record<string, string>> = { completed: 'Done' };

const COUNT_BY_TONE: Record<RowTone, string> = {
  neutral: 'text-text',
  danger: 'text-danger',
  success: 'text-success',
};

// Zero counts are dimmed so the active numbers stand out.
const countClass = (row: BoardRow) => (row.missing || row.value === 0 ? 'text-text-light' : COUNT_BY_TONE[row.tone]);

const RowCount = ({ row }: { row: BoardRow }) =>
  row.loading
    ? <Skeleton className="h-3.5 w-5 shrink-0" />
    : <span className={cn('shrink-0 font-bold tabular-nums leading-none t-stat sm:t-card sm:font-display sm:font-bold', countClass(row))}>{row.missing ? '-' : row.value}</span>;

interface ModuleStatCardProps {
  column: BoardColumn;
  className?: string;
}

const ModuleStatCardComponent = ({ column, className }: ModuleStatCardProps) => {
  const formatCount = useStatCountFormat();
  const Icon = column.icon;
  const tone = TONE[column.tone];
  const newItems = useNewItems(column.key);
  const fresh = newItems.length;
  const isApprovals = !!column.pills && column.pills.length > 0;

  return (
    // Each module is its own rounded card, so the grid needs no hairline dividers.
    <div
      className={cn(
        'relative flex min-w-0 flex-col justify-start gap-1.5 overflow-hidden rounded-2xl bg-surface p-4 text-left ring-1 ring-inset ring-border/60 transition-[box-shadow,ring-color] duration-150 ease-out hover:ring-primary-500/40 active:scale-[0.985] max-sm:gap-2 sm:min-h-44 2xl:p-5',
        // Approvals on a phone: title and total on the left, its figures beside them, chips underneath.
        // On a PC the approvals card leads the row, since it is the one that needs action.
        isApprovals && 'lg:order-first',
        isApprovals && 'min-[360px]:max-sm:grid min-[360px]:max-sm:grid-cols-[auto_minmax(0,1fr)] min-[360px]:max-sm:items-center min-[360px]:max-sm:gap-x-4 min-[360px]:max-sm:gap-y-3',
        className,
      )}
    >
      <StatLink
        to={column.href}
        aria-label={`${column.label}: ${column.failed ? 'could not load' : column.loading ? 'loading' : column.total}. ${column.totalLabel}${column.hint ? `. ${column.hint}` : ''}${fresh ? `. ${fresh} new for you` : ''}`}
        className="absolute inset-0 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/50"
      />

      <span className="pointer-events-none flex min-w-0 flex-col gap-1.5 max-sm:gap-1">
        <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
          <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-md text-white max-sm:hidden', tone.tile)} aria-hidden="true">
            <Icon size={12} strokeWidth={2.75} />
          </span>
          <span className="min-w-0 truncate t-meta font-display font-semibold text-text-secondary max-sm:t-section max-sm:font-bold max-sm:text-text">{column.label}</span>
        </span>

        {/* The headline number sits right under the title so it is read first. */}
        <span className="flex min-w-0 max-w-full items-start justify-between gap-2">
          <span className="flex min-w-0 flex-col gap-0.5">
            {column.loading
              ? <Skeleton className="h-7 w-10" />
              : <span className={cn('t-figure max-sm:text-3xl sm:t-stat', STAT_FIGURE, column.total > 0 ? tone.value : 'text-text-light')}>{column.failed ? '-' : formatCount(column.total)}</span>}
            <span className="t-meta text-text-muted line-clamp-2 max-sm:hidden">{column.totalLabel}</span>
            {column.hint && (
              <span className="inline-flex min-w-0 items-center gap-1.5 t-meta font-semibold text-primary-700 dark:text-primary-300">
                <CalendarClock size={14} strokeWidth={2.25} className="shrink-0" aria-hidden="true" />
                <span className="min-w-0 truncate">{column.hint}</span>
              </span>
            )}
          </span>
          {fresh > 0 && <NewChip items={newItems} label={column.label} moreHref={column.href} />}
        </span>
      </span>

      <span className="grid min-w-0 auto-cols-fr grid-flow-col divide-x divide-border/60 sm:grid-flow-row sm:grid-cols-2 sm:gap-1.5 sm:divide-x-0 sm:[&>:last-child:nth-child(odd)]:col-span-2">
        {column.rows.map((row) => (
          <StatLink
            key={row.key}
            to={row.href}
            aria-label={`${column.label}, ${row.label}: ${row.loading ? 'loading' : row.missing ? 'could not load' : row.value}. Open`}
            className={ROW_BASE}
          >
            <span className="min-w-0 max-w-full truncate t-card font-medium text-text-secondary sm:t-meta sm:text-text-muted" title={row.label}>
              {SHORT_LABEL[row.key] ?? row.label}
            </span>
            <RowCount row={row} />
          </StatLink>
        ))}
      </span>

      {column.pills && column.pills.length > 0 && (
        <span className="border-t border-border/60 pt-2 max-sm:col-span-2 max-sm:border-0 max-sm:pt-0">
          <ApprovalPills parts={column.pills} missing={column.failed} stacked />
        </span>
      )}
    </div>
  );
};

export const ModuleStatCard = memo(ModuleStatCardComponent);
