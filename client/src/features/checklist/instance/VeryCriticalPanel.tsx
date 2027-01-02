import { useMemo } from 'react';
import { CheckCheck, Clock3, TriangleAlert } from 'lucide-react';
import { useNavigate } from 'react-router';
import { InlineError } from '../../../components';
import { useAuth } from '../../../context/AuthContext';
import { useSharedNow } from '../../../lib/useSharedNow';
import { PhoneAvatar } from '../../tasks/phone/PhoneAvatar';
import { PhoneListRow, PhoneListSection, PhoneListSkeleton } from '../../tasks/phone/PhoneListRow';
import { useAssignableUsersQuery, useStoresQuery } from '../../tickets/hook';
import { RoundIcon } from '../../workPage/RecordDetail';
import { displayTitle } from '../checklistDisplay';
import { useVeryCriticalRunsQuery } from '../hook';
import { assigneeNames } from './assigneeNames';
import { veryCriticalRows } from './veryCriticalRuns';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';

const PREVIEW = 5;

/** Today's store and shutter checklists for Admin and PC, above everything else. Nothing shows on a day without any. */
export const VeryCriticalPanel = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const now = useSharedNow();
  const watches = user?.role === 'PC' || user?.role === 'ADMIN';
  const { data, isPending, isError, refetch } = useVeryCriticalRunsQuery(watches);
  const { data: stores } = useStoresQuery();
  const { data: people } = useAssignableUsersQuery();
  const [showAll, setShowAll] = useKeptOnBack('very-critical-all', false);
  const storeNames = useMemo(() => new Map((stores ?? []).map((s) => [s.id, s.name])), [stores]);
  const peopleNames = useMemo(() => new Map((people ?? []).map((u) => [u.id, `${u.firstName} ${u.lastName ?? ''}`.trim()])), [people]);
  const { left, done } = useMemo(() => veryCriticalRows(data ?? [], now), [data, now]);

  if (!watches) return null;
  if (isPending) return <PhoneListSkeleton label="Loading the very critical checklists" rows={3} />;
  if (isError && !data) return <InlineError message="Couldn't load the very critical checklists." onRetry={() => void refetch()} />;
  if (!data.length) return null;

  const shown = showAll ? left : left.slice(0, PREVIEW);
  return (
    <PhoneListSection
      title="Very critical today"
      line={`${done} of ${data.length} done`}
      aside={shown.length < left.length && (
        <button type="button" onClick={() => setShowAll(true)} className="-my-3 flex min-h-11 cursor-pointer items-center rounded-lg px-1 font-semibold text-primary-600 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:text-primary-300">See all {left.length}</button>
      )}
    >
      {left.length === 0 && (
        <li className="flex items-center gap-3 px-3 py-3 text-sm font-medium text-text">
          <RoundIcon size="sm" icon={CheckCheck} tone="bg-success-strong" />
          All store and shutter checklists are done.
        </li>
      )}
      {shown.map(({ run, label, urgent }) => (
        <PhoneListRow
          key={run.id}
          id={run.id}
          title={displayTitle(run.title)}
          avatar={<PhoneAvatar name={peopleNames.get(run.assigneeIds[0] ?? '') ?? storeNames.get(run.storeId)} status={urgent ? { label, icon: TriangleAlert, tone: 'bg-alert' } : { label, icon: Clock3, tone: 'bg-gold-deep' }} />}
          onOpen={() => void navigate(`/checklists/${run.id}`, { viewTransition: true })}
        >
          <span>
            <span className={urgent ? 'font-semibold text-alert dark:text-danger' : 'font-semibold text-text-secondary'}>{label}</span>
            {[storeNames.get(run.storeId), assigneeNames(run.assigneeIds, peopleNames)].filter(Boolean).map((fact) => ` · ${fact}`).join('')}
          </span>
        </PhoneListRow>
      ))}
    </PhoneListSection>
  );
};
