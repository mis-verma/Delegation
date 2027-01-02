import { CalendarCheck, CalendarDays, CalendarRange, ChartPie, Earth, Sun, Target, type LucideIcon } from 'lucide-react';
import type { ChecklistRecurrence } from '../../api/checklistDefinitions';

export const RECURRENCE_ICON: Record<ChecklistRecurrence, LucideIcon> = {
  DAILY: Sun,
  TWICE_WEEKLY: CalendarCheck,
  WEEKLY: CalendarRange,
  TWICE_MONTHLY: CalendarCheck,
  MONTHLY: CalendarDays,
  QUARTERLY: ChartPie,
  YEARLY: Earth,
  ONE_TIME: Target,
};

/** A colour each, apart from the status colours they sit beside, so a button and the cards it shows match. */
export const RECURRENCE_TONE: Record<ChecklistRecurrence, string> = {
  DAILY: 'bg-solid-todo',
  TWICE_WEEKLY: 'bg-solid-ticket',
  WEEKLY: 'bg-solid-ticket',
  TWICE_MONTHLY: 'bg-solid-delegation',
  MONTHLY: 'bg-solid-delegation',
  QUARTERLY: 'bg-priority-medium',
  YEARLY: 'bg-priority-critical',
  ONE_TIME: 'bg-solid-muted',
};
