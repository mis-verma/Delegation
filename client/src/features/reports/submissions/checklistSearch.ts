import type { ChecklistPerson, SubmissionChecklistOption } from '../../../api/checklistReports';
import type { ChecklistRecurrence } from '../../../api/checklistDefinitions';
import { RECURRENCE_ORDER } from '../../checklist/recurrenceRegistry';
import { shortSubmissionId } from './submissionFormat';

export type ChecklistMatch = { checklist: SubmissionChecklistOption; people: ChecklistPerson[] };

export type PersonSummary = {
  name: string;
  fills: number;
  reviews: number;
  byFrequency: { recurrence: ChecklistRecurrence; count: number }[];
};

export type PersonRole = ChecklistPerson['role'];

/**
 * Matches a checklist by its name or ID, or by anyone who fills or reviews it. With a role, only
 * people in that role count, and a name or ID match alone is not enough.
 */
export const matchChecklists = (list: SubmissionChecklistOption[], search: string, role: PersonRole | null = null): ChecklistMatch[] => {
  const needle = search.trim().toLowerCase();
  if (!needle) return list.map((checklist) => ({ checklist, people: [] }));
  const out: ChecklistMatch[] = [];
  for (const checklist of list) {
    const people = checklist.people.filter((p) => p.name.toLowerCase().includes(needle) && (!role || p.role === role));
    const byName = !role && (checklist.title.toLowerCase().includes(needle) || shortSubmissionId(checklist.id).toLowerCase().includes(needle));
    if (byName || people.length) out.push({ checklist, people });
  }
  return out;
};

const byOrder = (a: ChecklistRecurrence, b: ChecklistRecurrence) => RECURRENCE_ORDER.indexOf(a) - RECURRENCE_ORDER.indexOf(b);

/** One line per person the search found: how many checklists they fill and review, by frequency. */
export const summarizePeople = (matches: ChecklistMatch[]): PersonSummary[] => {
  const people = new Map<string, { fills: number; reviews: number; freq: Map<ChecklistRecurrence, number> }>();
  for (const { checklist, people: found } of matches) {
    for (const person of found) {
      const entry = people.get(person.name) ?? { fills: 0, reviews: 0, freq: new Map() };
      if (person.role === 'assignee') entry.fills += 1;
      else entry.reviews += 1;
      entry.freq.set(checklist.recurrence, (entry.freq.get(checklist.recurrence) ?? 0) + 1);
      people.set(person.name, entry);
    }
  }
  return [...people]
    .map(([name, e]) => ({
      name,
      fills: e.fills,
      reviews: e.reviews,
      byFrequency: [...e.freq].sort(([a], [b]) => byOrder(a, b)).map(([recurrence, count]) => ({ recurrence, count })),
    }))
    .sort((a, b) => b.fills + b.reviews - (a.fills + a.reviews) || a.name.localeCompare(b.name));
};

/** Daily first, then weekly, monthly and so on; each group keeps the list's own order. */
export const groupByFrequency = (matches: ChecklistMatch[]) => {
  const groups = new Map<ChecklistRecurrence, ChecklistMatch[]>();
  for (const m of matches) {
    const list = groups.get(m.checklist.recurrence);
    if (list) list.push(m);
    else groups.set(m.checklist.recurrence, [m]);
  }
  return [...groups].sort(([a], [b]) => byOrder(a, b)).map(([recurrence, items]) => ({ recurrence, items }));
};
