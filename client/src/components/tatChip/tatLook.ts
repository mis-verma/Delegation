import { AlarmClockOff, CalendarCheck, CalendarClock, CircleCheckBig, CircleSlash, Hourglass, type LucideIcon } from 'lucide-react';
import type { TatState } from '../../lib/tat';

interface Look {
  icon: LucideIcon;
  label: string;
  short: string;
  hint: string;
  /** Fill of the round icon. */
  tone: string;
}

/** One colour per state: blue on track, orange due today or done late, red late, green done on time, grey no TAT. */
export const TAT_LOOK: Readonly<Record<TatState, Look>> = {
  on_track: { icon: CalendarClock, label: 'On track', short: 'On track', hint: 'Open and inside its deadline.', tone: 'bg-priority-medium' },
  due_today: { icon: Hourglass, label: 'Due today', short: 'Today', hint: 'Open and the deadline is today.', tone: 'bg-status-progress' },
  late: { icon: AlarmClockOff, label: 'Late', short: 'Late', hint: 'Open and past its deadline.', tone: 'bg-alert' },
  done_on_time: { icon: CircleCheckBig, label: 'Done on time', short: 'On time', hint: 'Finished within its deadline.', tone: 'bg-success-strong' },
  done_late: { icon: CalendarCheck, label: 'Done late', short: 'Done late', hint: 'Finished after its deadline.', tone: 'bg-status-progress' },
  none: { icon: CircleSlash, label: 'No TAT', short: 'No TAT', hint: 'No deadline set, so it is not scored.', tone: 'bg-solid-muted' },
};
