import { ArrowDownAZ, Building2, CalendarOff, Clock, Crown, ListTree, Moon, TimerOff, Ticket, type LucideIcon } from 'lucide-react';
import type { Category, CategoryTatRow } from '../../api/categories';

export type UsageById = ReadonlyMap<string, CategoryTatRow>;

/** Below this share finished on time, a category counts as often late. */
const LATE_BELOW = 60;
const ticketsOf = (usage: UsageById, c: Category) => usage.get(c.id)?.total ?? 0;
/** Categories with no finished tickets sort after the ones that have a result. */
const onTimeOf = (usage: UsageById, c: Category) => usage.get(c.id)?.slaMetPct ?? 101;

export type CategoryNeed = 'head' | 'late' | 'idle' | 'nodue';

export const CATEGORY_NEEDS: Record<CategoryNeed, { label: string; icon: LucideIcon; tone: string; usesReport?: boolean; test: (c: Category, usage: UsageById) => boolean }> = {
  head: { label: 'Team head picks', icon: Crown, tone: 'bg-gold-deep', test: (c) => c.isActive && c.assigneeIds.length === 0 },
  late: { label: 'Often late', icon: TimerOff, tone: 'bg-danger', usesReport: true, test: (c, usage) => onTimeOf(usage, c) < LATE_BELOW },
  idle: { label: 'No tickets lately', icon: Moon, tone: 'bg-status-approve', usesReport: true, test: (c, usage) => ticketsOf(usage, c) === 0 },
  nodue: { label: 'No due time', icon: CalendarOff, tone: 'bg-primary-600', test: (c) => c.tatHours === null },
};
export const NEED_KEYS = Object.keys(CATEGORY_NEEDS) as CategoryNeed[];

export type CategorySort = 'name' | 'department' | 'tickets' | 'late' | 'due' | 'subs';
export const SORT_LABEL: Record<CategorySort, string> = {
  name: 'Name A-Z',
  department: 'Team',
  tickets: 'Tickets, most first',
  late: 'On time, lowest first',
  due: 'Due time, shortest first',
  subs: 'Subcategories, most first',
};
export const SORT_ICON: Record<CategorySort, LucideIcon> = { name: ArrowDownAZ, department: Building2, tickets: Ticket, late: TimerOff, due: Clock, subs: ListTree };

export const categorySorters = (usage: UsageById): Record<CategorySort, ((a: Category, b: Category) => number) | null> => ({
  name: null,
  department: (a, b) => (a.departmentId?.name ?? '').localeCompare(b.departmentId?.name ?? ''),
  tickets: (a, b) => ticketsOf(usage, b) - ticketsOf(usage, a),
  late: (a, b) => onTimeOf(usage, a) - onTimeOf(usage, b),
  due: (a, b) => (a.tatHours ?? Infinity) - (b.tatHours ?? Infinity) || 0,
  subs: (a, b) => b.subcategories.length - a.subcategories.length,
});

export const matchesCategory = (c: Category, needle: string): boolean =>
  [c.name, c.departmentId?.name, ...c.subcategories.map((s) => s.name), ...c.assigneeIds.map((p) => `${p.firstName} ${p.lastName ?? ''}`)]
    .some((text) => (text ?? '').toLowerCase().includes(needle));
