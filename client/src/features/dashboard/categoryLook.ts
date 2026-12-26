import { CheckSquare, ClipboardCheck, ListTodo, TicketCheck, type LucideIcon } from 'lucide-react';
import type { ActivityCategory } from './dashboardDisplay';

export const CATEGORY_ICON: Record<ActivityCategory, LucideIcon> = {
  checklist: ClipboardCheck,
  delegation: CheckSquare,
  ticket: TicketCheck,
  todo: ListTodo,
};

export const CATEGORY_TILE: Record<ActivityCategory, string> = {
  checklist: 'bg-solid-checklist',
  delegation: 'bg-solid-delegation',
  ticket: 'bg-solid-ticket',
  todo: 'bg-solid-todo',
};

