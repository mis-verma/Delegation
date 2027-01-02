import { IconChip, InlineError, PANEL_CLASS, Skeleton, SmoothRows } from '../../../components';
import { cn } from '@/lib/utils';
import { formatDayMonthYearUtc } from '../../../lib/dateFormat';
import type { ChecklistCadence, UpcomingChecklist } from '../../../api/checklistInstances';
import { useUpcomingChecklistsQuery } from '../hook';
import { displayTitle } from '../checklistDisplay';
import { RunName } from './RunName';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';

// Weekly, monthly, quarterly and yearly checklists that are not open yet. Without it their tab would look empty for
// most of the period, as if nobody had been given one.

const SHOWN = 5;

const day = (key: string) => formatDayMonthYearUtc(new Date(key));

interface UpcomingChecklistsProps {
  scope: 'mine' | 'team';
  cadence: Exclude<ChecklistCadence, 'DAILY'>;
  /** Keeps only the ones the filters of the list above let through. */
  matches?: (row: UpcomingChecklist) => boolean;
  /** Whose it is, for a list that covers more than one person. */
  describe?: (row: UpcomingChecklist) => string;
}

export const UpcomingChecklists = ({ scope, cadence, matches, describe }: UpcomingChecklistsProps) => {
  const [showAll, setShowAll] = useKeptOnBack('upcoming-all', false);
  const { data, isPending, isError, refetch } = useUpcomingChecklistsQuery(scope, cadence);
  const rows = matches ? data?.filter(matches) : data;

  if (isError && !data) return <InlineError message="Couldn't load what is coming up." onRetry={() => void refetch()} />;
  if (isPending) return <Skeleton className="h-28 w-full rounded-xl" />;
  if (!rows?.length) return null;

  return (
    <section aria-label="Coming up" className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 className="t-card font-display font-bold text-text">Coming up</h2>
        <IconChip label={rows.length} />
        <span className="h-px flex-1 bg-border/60" aria-hidden="true" />
      </div>
      <div className={cn(PANEL_CLASS, 'overflow-hidden')}>
        <SmoothRows items={showAll ? rows : rows.slice(0, SHOWN)} rowKey={(row) => row.definitionId} className="flex flex-col divide-y divide-border/60">
          {(row) => (
            <div className="flex min-h-14 items-center justify-between gap-3 px-3.5 py-2.5 sm:px-4">
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="line-clamp-2 t-card font-display font-semibold leading-snug text-text"><RunName name={displayTitle(row.name)} /></span>
                {describe && <span className="line-clamp-1 t-meta font-medium text-text-muted">{describe(row)}</span>}
              </span>
              <span className="flex shrink-0 flex-col items-end gap-0.5 t-meta tabular-nums">
                <span className="font-display font-semibold text-text">Opens {day(row.opensOn)}</span>
                <span className="text-text-muted">Due {day(row.dueOn)}</span>
              </span>
            </div>
          )}
        </SmoothRows>
        {rows.length > SHOWN && (
          <button
            type="button"
            onClick={() => setShowAll((on) => !on)}
            aria-expanded={showAll}
            className="flex min-h-11 w-full cursor-pointer items-center justify-center border-t border-border/60 t-meta font-display font-semibold text-primary-700 outline-none transition-colors duration-150 ease-out hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 dark:text-primary-300"
          >
            {showAll ? 'Show fewer' : `Show all ${rows.length}`}
          </button>
        )}
      </div>
    </section>
  );
};
