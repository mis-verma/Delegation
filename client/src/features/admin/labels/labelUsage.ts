import { ClipboardList, ListTodo, TicketCheck, type LucideIcon } from 'lucide-react';
import type { TagUsage } from '../../../api/tags';

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

interface UsageKind {
  key: 'tickets' | 'tasks' | 'todos';
  icon: LucideIcon;
  heading: string;
  one: string;
  many: string;
}

/** Everywhere a label can be used. */
export const USAGE_KINDS: readonly UsageKind[] = [
  { key: 'tickets', icon: TicketCheck, heading: 'Tickets', one: 'ticket', many: 'tickets' },
  { key: 'tasks', icon: ClipboardList, heading: 'Delegations', one: 'delegation', many: 'delegations' },
  { key: 'todos', icon: ListTodo, heading: 'To-dos', one: 'to-do', many: 'to-dos' },
];

export const isUnused = (tag: TagUsage) => USAGE_KINDS.every(({ key }) => !tag[key]);

export const usageText = (tag: TagUsage) =>
  USAGE_KINDS.flatMap(({ key, one, many }) => (tag[key] > 0 ? [plural(tag[key], one, many)] : [])).join(', ') || 'Not used';

/** Column widths shared by the list header and every row, so the figures line up from 640px up. */
export const LIST_COLS = {
  count: 'hidden w-20 shrink-0 text-right sm:block lg:w-24',
  status: 'hidden w-28 shrink-0 justify-end sm:flex',
};
