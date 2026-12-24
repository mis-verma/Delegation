import { AlarmClockOff, CalendarClock, Clock, ShieldAlert } from 'lucide-react';
import { IconChip, StatusChip } from '../../../components';
import { dueTooltip, getInstanceView, isNotOpenYet, isUnderReview } from '../checklistDisplay';
import { RunVerificationChip } from './RunVerificationChip';
import type { ChecklistInstance } from '../../../api/checklistInstances';

interface RunStatusChipsProps {
  instance: ChecklistInstance;
  now: number;
  /** Off where a column of its own already shows the approval, such as the table. */
  withVerification?: boolean;
}

/** Where a run stands, each fact said once: a finished run shows its approval in place of "Completed", an open one never says "Not submitted". */
export const RunStatusChips = ({ instance, now, withVerification = true }: RunStatusChipsProps) => {
  const view = getInstanceView(instance, now);
  const { chipStatus, doneLate, inLateWindow, closed, closedAt, opensOn, dueInDays, isComplete, overdue } = view;
  const reviewed = withVerification && isUnderReview(instance, view);
  const opensLabel = isNotOpenYet(view) ? `Opens ${opensOn}` : dueInDays !== null && !isComplete ? `Due in ${dueInDays}d` : null;
  // The late banner on the card already says "Overdue. Fill by", so the chip would only repeat it.
  const showStatus = !closed && !opensLabel && (reviewed ? overdue && !inLateWindow : !inLateWindow || !withVerification);
  return (
    <>
      {instance.isCritical && !isComplete && <IconChip icon={ShieldAlert} tone="bg-priority-critical" label="Critical" title="The department head can complete it if it is missed" />}
      {doneLate && <IconChip disc icon={Clock} tone="bg-status-progress" label="Done late" />}
      {closed && <IconChip disc icon={AlarmClockOff} tone="bg-alert" label="Missed" title={closedAt ? `Missed, closed ${closedAt}` : undefined} />}
      {opensLabel && <IconChip disc icon={CalendarClock} tone="bg-coral-500" label={opensLabel} />}
      {showStatus && <StatusChip status={chipStatus} title={dueTooltip(instance, chipStatus, now)} />}
      {reviewed && <RunVerificationChip instance={instance} />}
    </>
  );
};
