import { BellRing, UserRound } from 'lucide-react';
import { Button, InlineError } from '../../../components';
import type { DayCell, HeatmapRow } from '../../../api/exceptions';
import { displayTitle } from '../../checklist/checklistDisplay';
import { useIsReadOnlyViewer } from '../../owner/useReadOnlyViewer';
import { LevelAvatar } from '../AttentionParts';
import { dayLookOf, fullDayOf } from '../attentionDisplay';
import { isWaitingToday } from '../fillToday';
import { useNow, useRemindMutation } from '../useAttention';
import { DayPopupShell } from './DayPopupShell';
import { DayRunCard } from './DayRunCard';
import type { DayPopupPlace } from './useDayPopup';
import { DayRunsSkeleton } from './DayRunsSkeleton';
import { runsByNeed } from './dayRuns';
import { useDayRuns } from './useDayRuns';

/** Run titles often end in the assignee's name, which the popup's header already shows. */
const titleWithout = (title: string, personName: string) => {
  const clean = displayTitle(title);
  const suffix = ` · ${personName}`;
  return clean.endsWith(suffix) ? clean.slice(0, -suffix.length) : clean;
};

interface PersonDayPopupProps {
  place: DayPopupPlace;
  person: HeatmapRow;
  cell: DayCell;
  today: string;
  /** The days the arrows go to. Left out at either end. */
  prevDay?: string;
  nextDay?: string;
  onPrev?: () => void;
  onNext?: () => void;
  onOpenPerson: (userId: string) => void;
  onClose: () => void;
}

export const PersonDayPopup = ({ place, person, cell, today, prevDay, nextDay, onPrev, onNext, onOpenPerson, onClose }: PersonDayPopupProps) => {
  const now = useNow();
  const readOnly = useIsReadOnlyViewer();
  const remind = useRemindMutation();
  const runs = useDayRuns({ assigneeId: person.userId }, cell.date, [prevDay, nextDay]);
  const list = runsByNeed(runs.data ?? []);
  const reminded = remind.isSuccess && remind.variables?.[0] === person.userId;
  const canRemind = !readOnly && cell.date === today && isWaitingToday(cell);

  return (
    <DayPopupShell
      place={place}
      title={person.name}
      subtitle={`${cell.date === today ? 'Today' : fullDayOf(cell.date)} · ${cell.total > 1 ? `${cell.done} of ${cell.total} filled` : dayLookOf(cell).label}`}
      lead={<LevelAvatar name={person.name} src={person.avatarUrl} level={null} size="sm" />}
      onPrev={onPrev}
      onNext={onNext}
      onClose={onClose}
      footer={(
        <>
          <Button type="button" variant="outline" size="sm" className="h-11 min-w-0 flex-1 sm:h-9" onClick={() => onOpenPerson(person.userId)}>
            <UserRound aria-hidden="true" />
            <span className="truncate">Person details</span>
          </Button>
          {canRemind && (
            <Button type="button" size="sm" className="h-11 min-w-0 flex-1 sm:h-9" isLoading={remind.isPending} disabled={reminded} onClick={() => remind.mutate([person.userId])}>
              <BellRing aria-hidden="true" />
              <span className="truncate">{reminded ? 'Reminded' : 'Send reminder'}</span>
            </Button>
          )}
        </>
      )}
    >
      {runs.isPending ? (
        <DayRunsSkeleton />
      ) : runs.isError ? (
        <InlineError message="Couldn't load the answers." onRetry={() => void runs.refetch()} />
      ) : list.length === 0 ? (
        <p className="t-meta font-medium text-text-muted">No checklist was saved for this day.</p>
      ) : (
        list.map((run, i) => (
          <DayRunCard key={run.id} run={run} title={titleWithout(run.title, person.name)} now={now} collapsible={list.length > 1} defaultOpen={i === 0} ownerId={person.userId} />
        ))
      )}
    </DayPopupShell>
  );
};
