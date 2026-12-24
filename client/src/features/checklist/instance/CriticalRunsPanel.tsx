import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, IconChip, InlineError } from '../../../components';
import { PANEL_CLASS } from '../../../components/entityCard';
import { useAuth } from '../../../context/AuthContext';
import { useSharedNow } from '../../../lib/useSharedNow';
import type { HeadCriticalRun } from '../../../api/checklistInstances';
import { DashCardHeader } from '../../dashboard/DashCardHeader';
import { displayTitle } from '../checklistDisplay';
import { useHeadCriticalRunsQuery } from '../hook';
import { RECURRENCE_LABEL } from '../recurrenceRegistry';
import { byHeadUrgency, criticalStatus } from './criticalRuns';
import { isDepartmentHead } from './headCompletion';

const PREVIEW = 4;

const CriticalRow = ({ run, now }: { run: HeadCriticalRun; now: number }) => {
  const status = criticalStatus(run, now);
  return (
    <li>
      <Link
        to={`/checklists/${run.id}`}
        viewTransition
        className="flex min-h-16 items-center gap-3 px-4 py-3 outline-none transition-colors duration-150 ease-out hover:bg-surface-hover/50 focus-visible:bg-surface-hover active:bg-surface-hover sm:px-5"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="line-clamp-2 t-card font-display font-semibold leading-snug text-text">{displayTitle(run.title)}</span>
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <IconChip label={status.label} tone={status.urgent ? 'bg-alert' : 'bg-coral-500'} />
            <span className="min-w-0 truncate t-meta font-medium text-text-muted">
              {[RECURRENCE_LABEL[run.recurrence], `${run.doneItems}/${run.totalItems} done`, run.assigneeNames.join(', ')].filter(Boolean).join(' · ')}
            </span>
          </span>
        </span>
        {run.canComplete ? (
          <span className="inline-flex h-9 shrink-0 items-center rounded-full bg-primary-600 px-3.5 t-meta font-display font-semibold text-white">Complete</span>
        ) : (
          <ChevronRight className="size-4 shrink-0 text-text-light" aria-hidden="true" />
        )}
      </Link>
    </li>
  );
};

/** A department head's critical checklists: missed ones to complete now, then the ones still with the team. Nothing shows when there are none. */
export const CriticalRunsPanel = () => {
  const { user } = useAuth();
  const now = useSharedNow();
  const isHead = isDepartmentHead(user);
  const { data, isError, refetch } = useHeadCriticalRunsQuery(isHead);
  const [showAll, setShowAll] = useState(false);
  const runs = useMemo(() => [...(data ?? [])].sort(byHeadUrgency), [data]);

  if (!isHead) return null;
  if (isError && !data) return <InlineError message="Couldn't load your critical checklists." onRetry={() => void refetch()} />;
  if (!runs.length) return null;

  const missed = runs.filter((run) => run.canComplete).length;
  const shown = showAll ? runs : runs.slice(0, PREVIEW);

  return (
    <section aria-labelledby="critical-runs-heading" className={cn(PANEL_CLASS, 'flex flex-col overflow-hidden')}>
      <DashCardHeader
        id="critical-runs-heading"
        title="Critical checklists"
        count={missed}
        countLabel={`${missed} missed`}
        alert
        subtitle={missed ? 'Your team missed some. You can complete them.' : 'Still with your team. If one is missed, you can complete it.'}
        subtitleAlwaysVisible
      />
      <ul className="flex flex-col divide-y divide-border/60">
        {shown.map((run) => <CriticalRow key={run.id} run={run} now={now} />)}
      </ul>
      {runs.length > PREVIEW && (
        <Button variant="ghost" className="m-2 self-center" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
          {showAll ? 'Show fewer' : `Show all ${runs.length}`}
        </Button>
      )}
    </section>
  );
};
