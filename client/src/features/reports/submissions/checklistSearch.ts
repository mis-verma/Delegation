import type { ChecklistPerson, SubmissionChecklistOption } from '../../../api/checklistReports';
import type { ChecklistRecurrence } from '../../../api/checklistDefinitions';
import { RECURRENCE_ORDER } from '../../checklist/recurrenceRegistry';
import { shortSubmissionId } from './submissionFormat';

export type ChecklistMatch = { checklist: SubmissionChecklistOption; people: ChecklistPerson[] };

export type PersonSummary = {
  name: string;
  fills: number;
  reviews: number;
  /** Checklists still live, total runs and the latest run across everything the person is on. */
  live: number;
  runs: number;
  lastRunAt: string | null;
  byFrequency: { recurrence: ChecklistRecurrence; count: number }[];
};

export type Suggestion =
  | { kind: 'person'; name: string; count: number }
  | { kind: 'checklist'; id: string; title: string; recurrence: ChecklistRecurrence };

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
  type Entry = Omit<PersonSummary, 'name' | 'byFrequency'> & { freq: Map<ChecklistRecurrence, number> };
  const people = new Map<string, Entry>();
  for (const { checklist, people: found } of matches) {
    for (const person of found) {
      const entry = people.get(person.name) ?? { fills: 0, reviews: 0, live: 0, runs: 0, lastRunAt: null, freq: new Map() };
      if (person.role === 'assignee') entry.fills += 1;
      else entry.reviews += 1;
      if (checklist.isActive) entry.live += 1;
      entry.runs += checklist.runs;
      if (checklist.lastRunAt && (!entry.lastRunAt || checklist.lastRunAt > entry.lastRunAt)) entry.lastRunAt = checklist.lastRunAt;
      entry.freq.set(checklist.recurrence, (entry.freq.get(checklist.recurrence) ?? 0) + 1);
      people.set(person.name, entry);
    }
  }
  return [...people]
    .map(([name, { freq, ...e }]) => ({
      name,
      ...e,
      byFrequency: [...freq].sort(([a], [b]) => byOrder(a, b)).map(([recurrence, count]) => ({ recurrence, count })),
    }))
    .sort((a, b) => b.fills + b.reviews - (a.fills + a.reviews) || a.name.localeCompare(b.name));
};

const MAX_PEOPLE_SUGGESTIONS = 4;

/**
 * Type-ahead while the user types: people first (a name starting with the text ranks above one
 * that only contains it, then whoever is on more checklists), then checklists by name or ID.
 */
export const suggest = (list: SubmissionChecklistOption[], draft: string, limit = 7): Suggestion[] => {
  const needle = draft.trim().toLowerCase();
  if (!needle) return [];
  const counts = new Map<string, number>();
  for (const c of list) {
    for (const name of new Set(c.people.map((p) => p.name))) {
      if (name.toLowerCase().includes(needle)) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  const startsWord = (name: string) => name.toLowerCase().split(/\s+/).some((w) => w.startsWith(needle));
  const people: Suggestion[] = [...counts]
    .sort(([a, x], [b, y]) => Number(startsWord(b)) - Number(startsWord(a)) || y - x || a.localeCompare(b))
    .slice(0, MAX_PEOPLE_SUGGESTIONS)
    .map(([name, count]) => ({ kind: 'person', name, count }));
  const checklists: Suggestion[] = list
    .filter((c) => c.title.toLowerCase().includes(needle) || shortSubmissionId(c.id).toLowerCase().includes(needle))
    .slice(0, Math.max(0, limit - people.length))
    .map((c) => ({ kind: 'checklist', id: c.id, title: c.title, recurrence: c.recurrence }));
  return [...people, ...checklists];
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
