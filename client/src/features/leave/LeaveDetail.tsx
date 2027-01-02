import { ClipboardList, TicketCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { LeaveEntry } from '../../api/leave';
import { Button } from '../../components';
import { MoreButton } from '../../components/detailActions';
import { isHalfDay } from '../../lib/dayPart';
import { dayText, momentText } from '../../lib/dayText';
import { PhoneFact } from '../tasks/phone/PhoneFact';
import { RecordDetail, RecordFacts, RecordHead, RecordSection, RoundIcon } from '../workPage/RecordDetail';
import { useLeavePreviewQuery } from './hook';
import { UncoveredNotice } from './UncoveredNotice';
import { decisionTime, isAwaitingDecision, leaveDays, leaveRange, leaveStatusOf, leaveTitle, overlaps, plural, recentLeaveText, removeCopy, splitReason } from './leaveDisplay';

export interface LeaveActions {
  onApprove?: () => void;
  onReject?: () => void;
  onRemove?: () => void;
  onAskAgain?: () => void;
}

interface LeaveDetailProps {
  entry: LeaveEntry;
  /** Everyone's leave, to say who else is away. */
  all: readonly LeaveEntry[];
  today: string;
  now: number;
  actions: LeaveActions;
  onLeave: () => void;
}

const decidedText = (entry: LeaveEntry) => {
  const day = entry.decidedAt && dayText(new Date(entry.decidedAt));
  return [entry.autoApproved ? 'Approved on its own' : entry.decidedByName, day].filter(Boolean).join(', ');
};

/** What approving does to the checklists of those days. */
const ChecklistsThen = ({ entry }: { entry: LeaveEntry }) => {
  const { data } = useLeavePreviewQuery({ userId: entry.userId, startDate: entry.startDate, endDate: entry.endDate, dayPart: entry.dayPart });
  if (!data) return null;
  const when = isHalfDay(entry.dayPart) ? 'in this half of the day' : 'on these days';
  const runs = data.runs > 0 ? `${plural(data.runs, 'checklist')} ${when} will be removed when it is approved.` : `New checklists ${when} are skipped when it is approved.`;
  return (
    <RecordSection title={entry.mine ? 'What happens to your work' : 'Checklists'}>
      <p className="text-sm text-text-muted">{runs}{entry.mine && ' Tickets and delegations stay with you, so hand them over first.'}</p>
      <UncoveredNotice names={data.uncovered} mine={entry.mine} />
    </RecordSection>
  );
};

const OpenWork = ({ entry }: { entry: LeaveEntry }) => {
  const rows = [
    { key: 'tickets', count: entry.openTickets, noun: 'ticket', icon: TicketCheck, tone: 'bg-solid-ticket' },
    { key: 'delegations', count: entry.openDelegations, noun: 'delegation', icon: ClipboardList, tone: 'bg-solid-delegation' },
  ].filter((row) => row.count > 0);
  if (!rows.length) return null;
  return (
    <RecordSection title={entry.mine ? 'Still open for you' : 'Work still open'} count={entry.openTickets + entry.openDelegations}>
      <ul className="flex flex-col gap-2">
        {rows.map(({ key, count, noun, icon, tone }) => (
          <li key={key} className="flex items-center gap-3 text-sm font-medium text-text">
            <RoundIcon size="sm" icon={icon} tone={tone} />
            {plural(count, noun)}
          </li>
        ))}
      </ul>
    </RecordSection>
  );
};

/** One leave: when, why, what it leaves open and who else is away, with the buttons that move it on. */
export const LeaveDetail = ({ entry, all, today, now, actions, onLeave }: LeaveDetailProps) => {
  const waiting = isAwaitingDecision(entry);
  const declined = entry.status === 'DECLINED';
  const { kind, remark } = splitReason(entry.reason);
  const time = decisionTime(entry, now);
  const decided = decidedText(entry);
  const alsoAway = all.filter((e) => e.id !== entry.id && e.status === 'APPROVED' && e.userId !== entry.userId && e.departmentId === entry.departmentId && overlaps(e, entry));
  const canSeeMore = entry.mine || entry.decideBy !== null;
  const remove = actions.onRemove && removeCopy(entry, today);
  const withdraw = entry.mine && waiting;

  const footer = actions.onApprove && actions.onReject ? (
    <>
      <Button size="lg" variant="outline" className="min-w-0 flex-1 font-display" onClick={actions.onReject}>Reject</Button>
      <Button size="lg" variant="success" className="min-w-0 flex-1 font-display" onClick={actions.onApprove}>Approve</Button>
    </>
  ) : withdraw && remove ? (
    <Button size="lg" variant="outline" className="w-full font-display" onClick={actions.onRemove}>{remove.action}</Button>
  ) : actions.onReject ? (
    <Button size="lg" variant="outline" className="w-full font-display" onClick={actions.onReject}>Reject this leave</Button>
  ) : actions.onAskAgain && (
    <Button size="lg" className="w-full font-display" onClick={actions.onAskAgain}>Ask for other dates</Button>
  );

  return (
    <RecordDetail
      title="Leave"
      description={`${leaveTitle(entry)}, ${leaveRange(entry)}`}
      onLeave={onLeave}
      action={remove && !withdraw && <MoreButton title={leaveTitle(entry)} items={[{ label: remove.action, variant: 'destructive', onClick: actions.onRemove }]} />}
      footer={footer || undefined}
    >
      <RecordHead status={leaveStatusOf(entry, today)} title={leaveTitle(entry)} line={`${leaveDays(entry)} off, ${leaveRange(entry)}`} />
      {canSeeMore && (
        <RecordFacts>
          {kind && <PhoneFact label="Reason">{kind}</PhoneFact>}
          {!entry.mine && entry.departmentName && <PhoneFact label="Team">{entry.departmentName}</PhoneFact>}
          {actions.onReject && <PhoneFact label="Other leave, last 30 days">{recentLeaveText(all, entry, today)}</PhoneFact>}
          <PhoneFact label="Asked">{momentText(new Date(entry.createdAt), now)}</PhoneFact>
          {waiting && entry.decideBy && (
            <PhoneFact label="Decide by">
              <span className={cn('tabular-nums', time?.late && 'font-semibold text-alert dark:text-danger')}>
                {momentText(new Date(entry.decideBy), now)}{time?.late && `, ${time.text}`}
              </span>
            </PhoneFact>
          )}
          {!waiting && decided && <PhoneFact label={declined ? 'Rejected by' : 'Approved by'}>{decided}</PhoneFact>}
        </RecordFacts>
      )}
      {declined && entry.declineNote && (
        <RecordSection title="Why">
          <p className="rounded-xl bg-coral-50 px-3 py-2.5 text-sm font-medium break-words whitespace-pre-wrap text-text dark:bg-background">{entry.declineNote}</p>
        </RecordSection>
      )}
      {remark && (
        <RecordSection title="Remark">
          <p className="text-sm break-words whitespace-pre-wrap text-text-muted">{remark}</p>
        </RecordSection>
      )}
      {waiting && (entry.mine || entry.canDecide) && <ChecklistsThen entry={entry} />}
      {!declined && <OpenWork entry={entry} />}
      {!declined && (
        <RecordSection title="Also away then">
          <p className="text-sm text-text-muted">{alsoAway.length ? alsoAway.map((e) => `${e.mine ? 'You' : e.userName} (${leaveRange(e)})`).join(', ') : 'Nobody else on the team.'}</p>
        </RecordSection>
      )}
    </RecordDetail>
  );
};
