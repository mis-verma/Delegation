import { AlarmClockOff, CalendarCheck, CalendarClock, CircleCheckBig, CircleSlash, Hourglass, type LucideIcon } from 'lucide-react';
import type { TatState } from '../../lib/tat';

interface Look {
  icon: LucideIcon;
  label: string;
  short: string;
  hint: string;
  box: string;
}

/** One colour per state: blue on track, gold due today, red late, green done on time, orange done late, grey no TAT. */
export const TAT_LOOK: Readonly<Record<TatState, Look>> = {
  on_track: { icon: CalendarClock, label: 'On track', short: 'On track', hint: 'Open and inside its deadline.', box: 'border-vivid-sky/30 bg-vivid-sky/10 text-vivid-sky-text' },
  due_today: { icon: Hourglass, label: 'Due today', short: 'Today', hint: 'Open and the deadline is today.', box: 'border-gold/50 bg-gold/15 text-gold-deep dark:text-gold' },
  late: { icon: AlarmClockOff, label: 'Late', short: 'Late', hint: 'Open and past its deadline.', box: 'border-danger/30 bg-danger/10 text-danger' },
  done_on_time: { icon: CircleCheckBig, label: 'Done on time', short: 'On time', hint: 'Finished within its deadline.', box: 'border-vivid-green/30 bg-vivid-green/10 text-vivid-green-text' },
  done_late: { icon: CalendarCheck, label: 'Done late', short: 'Done late', hint: 'Finished after its deadline.', box: 'border-status-progress/35 bg-status-progress/10 text-status-progress' },
  none: { icon: CircleSlash, label: 'No TAT', short: 'No TAT', hint: 'No deadline set, so it is not scored.', box: 'border-border/60 bg-surface-hover/60 text-text-muted' },
};
