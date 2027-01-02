import { useMemo } from 'react';
import { Clock3, TriangleAlert } from 'lucide-react';
import { useNavigate } from 'react-router';
import { InlineError } from '../../../components';
import { useAuth } from '../../../context/AuthContext';
import { useSharedNow } from '../../../lib/useSharedNow';
import { PhoneAvatar } from '../../tasks/phone/PhoneAvatar';
import { PhoneListRow, PhoneListSection } from '../../tasks/phone/PhoneListRow';
import { displayTitle } from '../checklistDisplay';
import { useHeadCriticalRunsQuery } from '../hook';
import { shortName } from '../shortName';
import { byHeadUrgency, criticalStatus } from './criticalRuns';
import { isDepartmentHead } from './headCompletion';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';

const PREVIEW = 4;

/** A team head's critical checklists: missed ones to complete now, then the ones still with the team. Nothing shows when there are none. */
export const CriticalRunsPanel = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const now = useSharedNow();
  const isHead = isDepartmentHead(user);
  const { data, isError, refetch } = useHeadCriticalRunsQuery(isHead);
  const [showAll, setShowAll] = useKeptOnBack('critical-all', false);
  const runs = useMemo(() => [...(data ?? [])].sort(byHeadUrgency), [data]);

  if (!isHead) return null;
  if (isError && !data) return <InlineError message="Couldn't load your critical checklists." onRetry={() => void refetch()} />;
  if (!runs.length) return null;

  return (
    <PhoneListSection
      title="Critical checklists"
      count={runs.length}
      aside={!showAll && runs.length > PREVIEW && (
        <button type="button" onClick={() => setShowAll(true)} className="-my-3 flex min-h-11 cursor-pointer items-center rounded-lg px-1 font-semibold text-primary-600 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:text-primary-300">See all</button>
      )}
    >
      {(showAll ? runs : runs.slice(0, PREVIEW)).map((run) => {
        const status = criticalStatus(run, now);
        const open = () => void navigate(`/checklists/${run.id}`, { viewTransition: true });
        const people = run.assigneeNames.join(', ');
        return (
          <PhoneListRow
            key={run.id}
            id={run.id}
            title={shortName(displayTitle(run.title))}
            avatar={<PhoneAvatar name={run.assigneeNames[0]} status={status.urgent ? { label: status.label, icon: TriangleAlert, tone: 'bg-alert' } : { label: status.label, icon: Clock3, tone: 'bg-gold-deep' }} />}
            onOpen={open}
            action={run.canComplete ? { label: 'Complete', onClick: open, quiet: true } : undefined}
          >
            <span>
              {people && `${people} · `}
              <span className={status.urgent ? 'font-semibold text-alert dark:text-danger' : undefined}>{people ? status.label.charAt(0).toLowerCase() + status.label.slice(1) : status.label}</span>
            </span>
          </PhoneListRow>
        );
      })}
    </PhoneListSection>
  );
};
