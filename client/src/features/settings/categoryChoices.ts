import { z } from 'zod';
import type { Category, CategoryPriority } from '../../api/categories';
import { PRIORITY_CONFIG } from '../tickets/ticketDisplay';
import type { PillChoice } from './ChoicePills';

export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const satisfies readonly CategoryPriority[];

export const PRIORITY_CHOICES: readonly PillChoice<CategoryPriority>[] = PRIORITIES.map((value) => ({ value, label: PRIORITY_CONFIG[value].label, icon: PRIORITY_CONFIG[value].icon }));

/** The longest due time the server accepts: 90 days. */
const MAX_HOURS = 24 * 90;
export const HOURS_ERROR = `Enter whole hours, 1 to ${MAX_HOURS}`;

export const isHours = (text: string) => /^[0-9]+$/.test(text) && Number(text) > 0 && Number(text) <= MAX_HOURS;

/** Hours typed in a form: empty means the category has no due time of its own. */
export const hoursField = z.string().refine((v) => !v || isHours(v), HOURS_ERROR);

/** 48 becomes "2 days", 36 stays "36 hours". */
export const hoursText = (hours: number): string => {
  const [n, unit] = hours % 24 === 0 ? [hours / 24, 'day'] : [hours, 'hour'];
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
};

export const personName = (p: { firstName: string; lastName: string | null }) => `${p.firstName} ${p.lastName ?? ''}`.trim();

/** Who gets a category's tickets, in one short line. */
export const peopleText = ({ assigneeIds: people }: Pick<Category, 'assigneeIds'>): string => {
  if (people.length === 0) return 'Team head picks';
  const first = personName(people[0]);
  return people.length > 1 ? `${first} +${people.length - 1}` : first;
};
