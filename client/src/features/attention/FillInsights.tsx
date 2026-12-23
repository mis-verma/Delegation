import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import type { FillHeatmap } from '../../api/exceptions';

const WEEKDAY_NAME = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

interface FillInsightsProps {
  mostMissed: NonNullable<FillHeatmap['mostMissed']>;
  worstWeekday: FillHeatmap['worstWeekday'];
  /** How completion moved against the period before. Phones read it here: their figure row has no room for it. */
  change: string | null;
  /** The By checklist address for one checklist, in the same period and place. */
  hrefFor: (name: string) => string;
  className?: string;
}

/** What is behind the misses: the checklists most often left empty and the weakest day of the week. */
export const FillInsights = ({ mostMissed, worstWeekday, change, hrefFor, className }: FillInsightsProps) => {
  if (mostMissed.length === 0 && !worstWeekday && !change) return null;
  return (
    <section aria-label="What gets missed" className={cn('flex flex-col gap-1 rounded-xl border border-border bg-surface p-3 sm:px-4', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="t-card font-display font-bold leading-snug text-text">{mostMissed.length > 0 ? 'Missed most' : 'Trend'}</h2>
        {change && <p className="t-meta font-medium text-text-muted sm:hidden">Completion {change}</p>}
        {worstWeekday && worstWeekday.missed > 0 && (
          <p className="t-meta font-medium text-text-muted" title={`${worstWeekday.missed} of ${worstWeekday.due} not filled`}>
            Weakest day: <span className="font-display font-semibold text-text">{WEEKDAY_NAME[worstWeekday.weekday]}</span>, {Math.round((worstWeekday.missed / worstWeekday.due) * 100)}% missed
          </p>
        )}
      </div>
      {mostMissed.length > 0 && (
        <ul className="flex min-w-0 flex-col max-sm:divide-y max-sm:divide-border/60 sm:-mx-2 sm:flex-row sm:items-center xl:max-2xl:[&>li:nth-child(n+3)]:hidden">
          {mostMissed.map((c) => (
            <li key={c.definitionId} className="min-w-0">
              <Link to={hrefFor(c.name)} className="flex min-h-11 items-center gap-2 rounded-lg outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:min-h-8 sm:px-2" title={`${c.name}: ${c.missed} of ${c.due} not filled`}>
                <span className="min-w-0 flex-1 t-meta font-display font-semibold leading-snug text-text sm:truncate">{c.name}</span>
                <span className="shrink-0 t-meta font-medium tabular-nums text-text-muted"><span className="font-bold text-vivid-red-text">{c.missed}</span> of {c.due}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
