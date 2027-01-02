import type { LeaveEntry } from '../../api/leave';
import { IconChip } from '../../components';
import { cn } from '@/lib/utils';
import { isHalfDay } from '../../lib/dayPart';
import { dayFromKey, dayText } from '../../lib/dayText';
import { PhoneAvatar } from '../tasks/phone/PhoneAvatar';
import { PhoneDecision, PhoneListRow } from '../tasks/phone/PhoneListRow';
import { DateTile } from '../workPage/RecordDetail';
import { decisionTime, isAwaitingDecision, leaveDays, leaveRange, leaveStatusOf, leaveTitle, phaseOf, splitReason } from './leaveDisplay';

interface LeaveRowProps {
  entry: LeaveEntry;
  today: string;
  now: number;
  /** In a list of only this person's leave the days are the name. */
  own: boolean;
  selected: boolean;
  onOpen: (entry: LeaveEntry) => void;
  /** Left out when the buttons are already in view beside the list. */
  onApprove?: (entry: LeaveEntry) => void;
  onReject?: (entry: LeaveEntry) => void;
}

export const LeaveRow = ({ entry, today, now, own, selected, onOpen, onApprove, onReject }: LeaveRowProps) => {
  const status = leaveStatusOf(entry, today);
  const reason = splitReason(entry.reason);
  const note = reason.kind ?? reason.remark;
  const open = () => onOpen(entry);

  if (own) {
    return (
      <PhoneListRow id={entry.id} title={leaveRange(entry)} avatar={<DateTile date={entry.startDate} />} onOpen={open} selected={selected} note={note}>
        <span className="flex flex-wrap items-center gap-x-1.5">
          <IconChip icon={status.icon} tone={status.tone} label={status.label} className="h-6 font-medium" />
          <span>· {leaveDays(entry)}</span>
        </span>
      </PhoneListRow>
    );
  }

  const time = isAwaitingDecision(entry) ? decisionTime(entry, now) : null;
  const isAway = entry.status === 'APPROVED' && phaseOf(entry, today) === 'now';
  const facts = isAway && !isHalfDay(entry.dayPart) ? [`Until ${dayText(dayFromKey(entry.endDate))}`] : [leaveRange(entry), leaveDays(entry)];
  if (isAwaitingDecision(entry) && !entry.canDecide) facts.push(status.label.toLowerCase().replace('admin or pc', 'Admin or PC'));
  if (entry.status === 'DECLINED') facts.push('rejected');

  return (
    <PhoneListRow
      id={entry.id}
      title={leaveTitle(entry)}
      avatar={<PhoneAvatar name={entry.userName} status={status} />}
      onOpen={open}
      selected={selected}
      note={note}
      buttons={onApprove && onReject && <PhoneDecision title={entry.userName} backLabel="Reject" onBack={() => onReject(entry)} onApprove={() => onApprove(entry)} />}
    >
      <span>
        <span className="sr-only">{status.label}. </span>
        <span className="tabular-nums">{facts.join(' · ')}</span>
        {time && <> · <span className={cn('tabular-nums', time.late && 'font-semibold text-alert dark:text-danger')}>{time.text}</span></>}
      </span>
    </PhoneListRow>
  );
};
