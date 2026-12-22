import { memo } from 'react';
import { ChevronRight, Info, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '../../components/skeleton';
import { ModuleStatCard } from './ModuleStatCard';
import { StatLink } from './StatLink';
import type { BoardColumn, BoardSummary } from './boardTypes';

export type { BoardApprovalPart, BoardApprovals, BoardColumn, BoardPart, BoardRow, BoardSummary, BoardTone } from './boardTypes';

const COLS: Record<number, string> = {
  2: 'sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2',
  3: 'sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3',
  // Four across only from 1440px; narrower, each card would be too thin for its figure tiles.
  4: 'sm:grid-cols-2 min-[90rem]:grid-cols-4',
};

interface StatBoardProps {
  summary: BoardSummary;
  columns: readonly BoardColumn[];
  label: string;
  note?: string;
}

export const StatBoard = memo(({ summary, columns, label, note }: StatBoardProps) => {
  const SummaryIcon = summary.icon;
  const approvals = summary.approvals;
  const odd = columns.length % 2 === 1;

  return (
    <div role="group" aria-label={label} className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)]">
      {/* Phones skip the totals here (each card below carries its own); the note gets a quiet line of its own instead. */}
      {note && (
        <p className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 t-meta text-text-secondary sm:hidden">
          <Info size={16} className="shrink-0 text-text-muted" aria-hidden="true" />
          {note}
        </p>
      )}
      <section aria-label={`${summary.label} by area`} className="flex min-w-0 flex-col gap-3 rounded-2xl bg-primary-800 p-4 text-white max-sm:hidden sm:p-5 dark:bg-primary-700">
        <StatLink
          to={summary.href}
          aria-label={`${summary.label}: ${summary.failed ? 'could not load' : summary.loading ? 'loading' : summary.total}. ${summary.caption}. Open the full list`}
          className="-m-1 flex min-h-11 items-start justify-between gap-3 rounded-lg p-1 outline-none max-sm:hidden sm:min-h-0 transition-colors duration-150 hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <span className="flex min-w-0 flex-col gap-1">
            <span className="inline-flex items-center gap-2 t-meta font-display font-semibold text-white/80">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/15" aria-hidden="true">
                <SummaryIcon size={16} strokeWidth={2.5} />
              </span>
              {summary.label}
            </span>
          </span>
          {summary.loading
            ? <Skeleton className="h-8 w-12 bg-white/15" />
            : <span className="t-figure font-figure font-extrabold leading-none tabular-nums">{summary.failed ? '-' : summary.total}</span>}
        </StatLink>

        <ul className="flex flex-col divide-y divide-white/10 rounded-xl bg-white/5 max-sm:hidden">
          {summary.parts.map((p) => {
            const Icon = p.icon;
            return (
              <li key={p.key}>
                <StatLink
                  to={p.href}
                  aria-label={`${summary.label}, ${p.label}: ${p.loading ? 'loading' : p.missing ? 'could not load' : p.value}. Open`}
                  className="group flex min-h-11 items-center gap-2.5 px-3 py-1.5 outline-none transition-colors duration-150 hover:bg-white/10 focus-visible:bg-white/10 active:bg-white/15"
                >
                  <Icon size={16} className="shrink-0 text-white/70" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate t-card font-display font-semibold">{p.label}</span>
                  {p.loading
                    ? <Skeleton className="h-4 w-6 bg-white/15" />
                    : <span className="t-card font-figure font-extrabold tabular-nums">{p.missing ? '-' : p.value}</span>}
                  <ChevronRight size={16} className="shrink-0 text-white/60 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
                </StatLink>
              </li>
            );
          })}
        </ul>

        {approvals && (
          <div className="flex flex-col gap-1.5 rounded-xl bg-white/5 px-3 py-2 max-sm:hidden">
            <StatLink
              to={approvals.href ?? summary.href}
              aria-label={`${approvals.label}: ${approvals.failed ? 'could not load' : approvals.value}. Open`}
              className="group -mx-1 flex min-h-11 items-center gap-2.5 rounded-lg px-1 outline-none sm:min-h-8 transition-colors duration-150 hover:bg-white/10 focus-visible:bg-white/10 active:bg-white/15"
            >
              <ShieldCheck size={16} className="shrink-0 text-white/70" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate t-card font-display font-semibold">{approvals.label}</span>
              {approvals.loading
                ? <Skeleton className="h-4 w-6 bg-white/15" />
                : <span className="t-card font-figure font-extrabold tabular-nums">{approvals.failed ? '-' : approvals.value}</span>}
              <ChevronRight size={16} className="shrink-0 text-white/60 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </StatLink>
          </div>
        )}

        {note && <p className="t-meta text-white/60">{note}</p>}
      </section>

      <div className={cn('grid grid-cols-1 gap-3', COLS[columns.length] ?? COLS[4])}>
        {columns.map((column, index) => (
          <ModuleStatCard
            key={column.key}
            column={column}
            className={odd && index === columns.length - 1 ? 'lg:col-span-2 xl:col-span-1' : undefined}
          />
        ))}
      </div>
    </div>
  );
});
StatBoard.displayName = 'StatBoard';
