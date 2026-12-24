import { useMemo } from 'react';
import { Link } from 'react-router';
import { ChevronRight, Store } from 'lucide-react';
import { cn } from '@/lib/utils';
import { EmptyState, InlineError, PANEL_CLASS, Skeleton } from '../../components';
import { formatPctFixed } from '../../lib/percent';
import { DashCardHeader, DashCardLink } from '../dashboard/DashCardHeader';
import { scorecardRowHref } from '../dashboard/scoreDrill';
import { TONE_TEXT, TONE_WORD, toneOf } from '../dashboard/scoreTone';
import { useScoreExplorer } from '../scores/useScoreExplorer';

const SHOWN = 4;

/** The stores by score, lowest first, because the lowest is the one to ask about. */
export const OwnerStoresCard = ({ from, to }: { from: string; to: string }) => {
  const query = useScoreExplorer({ from, to, view: 'store' });
  const data = query.updating ? undefined : query.data;
  const rows = useMemo(
    () => (data?.rows ?? [])
      .filter((r) => r.rankable && r.totalDue > 0 && r.overall !== null)
      .sort((a, b) => (a.overall as number) - (b.overall as number) || b.totalDue - a.totalDue || a.name.localeCompare(b.name)),
    [data],
  );
  const allHref = `/admin/scores?${new URLSearchParams({ view: 'store', from, to }).toString()}`;

  return (
    <section aria-labelledby="owner-stores-heading" className={cn(PANEL_CLASS, 'flex flex-1 flex-col overflow-hidden')}>
      <DashCardHeader
        id="owner-stores-heading"
        title={rows.length > SHOWN ? 'Lowest stores' : 'Stores'}
        action={<DashCardLink to={allHref} label="Open every store score">All stores</DashCardLink>}
      />
      {query.isError && !data ? (
        <div className="px-4 pb-4"><InlineError message="Couldn't load the store scores." onRetry={() => void query.refetch()} /></div>
      ) : !data ? (
        <div className="flex flex-col divide-y divide-border/60 border-t border-border/60" role="status" aria-label="Loading the store scores">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex min-h-13 items-center justify-between gap-3 px-4 sm:px-5">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-4 w-12" />
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="px-4 pb-4"><EmptyState size="compact" icon={Store} title="Nothing was due" description="Stores show here once work comes due in this period." /></div>
      ) : (
        <ul className="flex flex-col divide-y divide-border/60 border-t border-border/60">
          {rows.slice(0, SHOWN).map((row) => {
            const tone = toneOf(row.overall);
            return (
              <li key={row.id}>
                <Link
                  to={scorecardRowHref('store', row.id, from, to)}
                  viewTransition
                  aria-label={`${row.name}, ${formatPctFixed(row.overall)}, ${TONE_WORD[tone]}, ${row.totalDue} due. Open the store`}
                  className="flex min-h-13 items-center gap-3 px-4 py-2 outline-none transition-colors duration-150 ease-out hover:bg-surface-hover/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 active:bg-surface-hover sm:px-5"
                >
                  <span className="min-w-0 flex-1 line-clamp-2 t-card font-display font-semibold leading-snug text-text">{row.name}</span>
                  <span className="shrink-0 t-meta font-medium tabular-nums text-text-muted">{row.totalDue} due</span>
                  <span className={cn('w-16 shrink-0 text-right t-card font-display font-bold tabular-nums', TONE_TEXT[tone])}>{formatPctFixed(row.overall)}</span>
                  <ChevronRight className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
