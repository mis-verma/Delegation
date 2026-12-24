import { formatDayMonthUtc } from '../../../lib/dateFormat';
import type { HeadCriticalRun } from '../../../api/checklistInstances';
import { timeLeft } from './alarmStatus';

/** What the head can complete now comes first, the one closing soonest on top; then the rest by due date. */
export const byHeadUrgency = (a: HeadCriticalRun, b: HeadCriticalRun): number =>
  Number(b.canComplete) - Number(a.canComplete)
  || (a.canComplete ? a.headClosesAt.localeCompare(b.headClosesAt) : a.dueOn.localeCompare(b.dueOn));

/** Where a critical checklist stands for the head, in a few words. */
export const criticalStatus = (run: HeadCriticalRun, now: number): { label: string; urgent: boolean } => {
  if (run.sentBack) return { label: 'Sent back', urgent: true };
  if (run.canComplete) return { label: `Missed, ${timeLeft(new Date(run.headClosesAt).getTime() - now)} left`, urgent: true };
  return { label: `Due ${formatDayMonthUtc(new Date(run.dueOn))}`, urgent: false };
};
