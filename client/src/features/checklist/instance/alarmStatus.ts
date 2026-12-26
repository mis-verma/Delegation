import { describeInstanceEnd } from '../checklistDisplay';
import type { ChecklistAlarm } from '../../../api/checklistInstances';

const MIN = 60_000;
const HOUR = 60 * MIN;

/** "12 min", "5 hours", "3 days": how long is left, rounded down so it never promises more time than there is. */
export const timeLeft = (ms: number) => {
  if (ms < HOUR) return `${Math.max(1, Math.floor(ms / MIN))} min`;
  if (ms < 48 * HOUR) {
    const h = Math.floor(ms / HOUR);
    return `${h} ${h === 1 ? 'hour' : 'hours'}`;
  }
  return `${Math.floor(ms / (24 * HOUR))} days`;
};

const clockOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });

/** The big status line and the sentence under it. */
export const alarmStatus = (alarm: ChecklistAlarm, now: number): { headline: string; detail: string } => {
  const closesMs = new Date(alarm.closesAt).getTime();
  const lastChance = describeInstanceEnd(closesMs);
  if (alarm.asHead) {
    return {
      headline: 'Missed by your team',
      detail: `It is critical, so you can complete it for them. ${timeLeft(closesMs - now)} left, until ${lastChance}. It will count as filled late.`,
    };
  }
  if (alarm.late && alarm.staysOpen) return { headline: 'Overdue', detail: 'It stays open until you submit it. It will count as filled late.' };
  if (alarm.late) {
    return {
      headline: 'Overdue',
      detail: `You can still finish it for ${timeLeft(closesMs - now)}, until ${lastChance}. It will count as filled late.`,
    };
  }
  if (alarm.kind === 'CLOSING') {
    return {
      headline: `Closes in ${timeLeft(new Date(alarm.deadlineAt).getTime() - now)}`,
      detail: `Finish it before ${clockOf(alarm.deadlineAt)}.`,
    };
  }
  const closing = alarm.staysOpen ? '.' : `; it closes at ${lastChance}.`;
  const lateNote = closesMs > new Date(alarm.deadlineAt).getTime() ? ` After today it counts as late${closing}` : '';
  return { headline: 'Due today', detail: `Finish it today to stay on time.${lateNote}` };
};

/** What the alarm asks for, above the checklist's name. */
export const alarmAsk = (alarm: Pick<ChecklistAlarm, 'asHead'>): string =>
  alarm.asHead ? 'A critical checklist needs you. Kindly complete it.' : 'This checklist is awaiting you. Kindly fill it.';
