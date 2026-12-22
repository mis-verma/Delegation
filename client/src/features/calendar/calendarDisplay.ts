import { CheckSquare, ListTodo, TicketCheck, ClipboardCheck, type LucideIcon } from 'lucide-react';
import { ACTIVITY_CATEGORY_DOT_CLASS } from '../dashboard/dashboardDisplay';
import { EVENT_TYPE_ICONS, EVENT_TYPE_LABELS } from '../events/eventDisplay';
import type { EventType } from '../../api/events';

export type CalendarItemType = 'delegation' | 'ticket' | 'checklist' | 'todo' | EventType;

export interface CalendarItem {
  id: string;
  title: string;
  type: CalendarItemType;
  date: Date;
  completed: boolean;
  overdue: boolean;
  link: string;
  allDay?: boolean;
}

export const localDayKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const dateFromDayKey = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const CALENDAR_ITEM_LABEL: Record<CalendarItemType, string> = {
  delegation: 'Delegation',
  ticket: 'Ticket',
  checklist: 'Checklist',
  todo: 'To-do',
  ...EVENT_TYPE_LABELS,
};

export const CALENDAR_ITEM_ICON: Record<CalendarItemType, LucideIcon> = {
  delegation: CheckSquare,
  ticket: TicketCheck,
  checklist: ClipboardCheck,
  todo: ListTodo,
  ...EVENT_TYPE_ICONS,
};

export const CALENDAR_ITEM_DOT_CLASS: Record<CalendarItemType, string> = {
  delegation: ACTIVITY_CATEGORY_DOT_CLASS.delegation,
  ticket: ACTIVITY_CATEGORY_DOT_CLASS.ticket,
  checklist: ACTIVITY_CATEGORY_DOT_CLASS.checklist,
  todo: ACTIVITY_CATEGORY_DOT_CLASS.todo,
  // Events stay grey and differ by icon, so the four kinds of work keep a colour each.
  DEADLINE: 'bg-text-muted',
  ANNOUNCEMENT: 'bg-text-muted',
  BROADCAST: 'bg-text-muted',
};

const EVENT_LOOK = { text: 'text-text-muted', tint: 'bg-surface-hover' };

export const CALENDAR_ITEM_LOOK: Record<CalendarItemType, { text: string; tint: string }> = {
  delegation: { text: 'text-activity-delegation', tint: 'bg-activity-delegation/10' },
  ticket: { text: 'text-activity-ticket', tint: 'bg-activity-ticket/10' },
  checklist: { text: 'text-activity-checklist dark:text-primary-300', tint: 'bg-activity-checklist/10' },
  todo: { text: 'text-activity-todo', tint: 'bg-activity-todo/10' },
  DEADLINE: EVENT_LOOK,
  ANNOUNCEMENT: EVENT_LOOK,
  BROADCAST: EVENT_LOOK,
};

export type CalendarFilterKey = 'checklist' | 'ticket' | 'delegation' | 'todo' | 'event';

export const calendarFilterKey = (type: CalendarItemType): CalendarFilterKey =>
  type === 'delegation' || type === 'ticket' || type === 'checklist' || type === 'todo' ? type : 'event';

export const dayKey = (d: Date): string => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export const isSameCalendarDay = (a: Date, b: Date): boolean => dayKey(a) === dayKey(b);

export const buildMonthGrid = (year: number, month: number): Date[] => {
  const firstOfMonth = new Date(year, month, 1);
  const gridStart = new Date(year, month, 1 - firstOfMonth.getDay());
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    return d;
  });
};

export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export type CalendarCreateKind = 'delegation' | 'ticket' | 'todo';

export const CALENDAR_CREATE_OPTIONS: { kind: CalendarCreateKind; title: string; hint: string }[] = [
  { kind: 'delegation', title: 'New delegation', hint: 'Give someone work with a due date' },
  { kind: 'ticket', title: 'New ticket', hint: 'Raise an issue or request' },
  { kind: 'todo', title: 'New to-do', hint: 'A private note to self. Only you see it' },
];

export type CalendarItemState = 'completed' | 'overdue' | 'pending';

export const calendarItemState = (item: Pick<CalendarItem, 'completed' | 'overdue'>): CalendarItemState =>
  item.completed ? 'completed' : item.overdue ? 'overdue' : 'pending';

export const defaultDueFor = (day: Date, nowMs: number): Date | undefined => {
  const evening = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 18, 0, 0, 0);
  if (evening.getTime() > nowMs) return evening;
  const soon = new Date(nowMs + 60 * 60 * 1000);
  return isSameCalendarDay(soon, day) ? soon : undefined;
};

const NEAR_DAY_LABEL: Record<number, string> = { [-1]: 'Yesterday', 0: 'Today', 1: 'Tomorrow' };

export const relativeDayLabel = (day: Date, today: Date): string => {
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((start(day) - start(today)) / 86_400_000);
  return NEAR_DAY_LABEL[diff] ?? day.toLocaleDateString(undefined, { weekday: 'long' });
};
