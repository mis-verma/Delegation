import { cn } from '@/lib/utils';
import { IconChip } from '../../../components';
import type { ChecklistDefinition } from '../../../api/checklistDefinitions';
import { RECURRENCE_ICON, RECURRENCE_TONE } from '../recurrenceIcons';
import { compactScheduleLabel, longScheduleLabel } from './scheduleLabel';

type Schedule = Pick<ChecklistDefinition, 'recurrence' | 'activeWeekdays' | 'occurrenceDays' | 'scoringMode'> & { endDate?: string | null };

/** How often a checklist repeats, in the icon and colour of its button over the list. */
export const RepeatChip = ({ schedule, className }: { schedule: Schedule; className?: string }) => (
  <IconChip
    icon={RECURRENCE_ICON[schedule.recurrence]}
    tone={RECURRENCE_TONE[schedule.recurrence]}
    label={compactScheduleLabel(schedule)}
    title={longScheduleLabel(schedule)}
    className={cn('h-6 flex-1', className)}
  />
);
