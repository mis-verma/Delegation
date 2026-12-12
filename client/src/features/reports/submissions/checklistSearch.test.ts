import { describe, expect, it } from 'vitest';
import type { SubmissionChecklistOption } from '../../../api/checklistReports';
import { groupByFrequency, matchChecklists, suggest, summarizePeople } from './checklistSearch';

const ck = (id: string, title: string, recurrence: SubmissionChecklistOption['recurrence'], people: SubmissionChecklistOption['people']): SubmissionChecklistOption => ({
  id, title, recurrence, people, runs: 1, isActive: true, lastRunAt: null, storeCount: 1,
});

const list = [
  ck('aaaaaaaaMONTHLY1', 'Monthly audit', 'MONTHLY', [{ id: 'harsh', name: 'Harsh Verma', role: 'assignee' }]),
  ck('aaaaaaaaDAILY001', 'Store opening', 'DAILY', [{ id: 'ravi', name: 'Ravi Shah', role: 'assignee' }, { id: 'harsh', name: 'Harsh Verma', role: 'reviewer' }]),
  ck('aaaaaaaaWEEKLY01', 'Weekly stock', 'WEEKLY', [{ id: 'harsh', name: 'Harsh Verma', role: 'assignee' }]),
  ck('aaaaaaaaDAILY002', 'Cash count', 'DAILY', [{ id: 'neha', name: 'Neha', role: 'assignee' }]),
];

describe('matchChecklists', () => {
  it('finds every checklist a person fills or reviews, whatever its frequency', () => {
    const found = matchChecklists(list, '  harsh ');
    expect(found.map((m) => m.checklist.title)).toEqual(['Monthly audit', 'Store opening', 'Weekly stock']);
    expect(found[1].people).toEqual([{ id: 'harsh', name: 'Harsh Verma', role: 'reviewer' }]);
  });

  it('matches the checklist name and the short ID too', () => {
    expect(matchChecklists(list, 'cash').map((m) => m.checklist.title)).toEqual(['Cash count']);
    expect(matchChecklists(list, 'weekly01').map((m) => m.checklist.title)).toEqual(['Weekly stock']);
    expect(matchChecklists(list, '')).toHaveLength(4);
  });
});

describe('matchChecklists with a role', () => {
  it('keeps only checklists the person fills, or only those they review', () => {
    expect(matchChecklists(list, 'harsh', 'assignee').map((m) => m.checklist.title)).toEqual(['Monthly audit', 'Weekly stock']);
    expect(matchChecklists(list, 'harsh', 'reviewer').map((m) => m.checklist.title)).toEqual(['Store opening']);
  });

  it('ignores a checklist-name match once a role is picked', () => {
    expect(matchChecklists(list, 'cash', 'assignee')).toEqual([]);
  });
});

describe('summarizePeople', () => {
  it('counts fills and reviews per person, frequencies in schedule order', () => {
    expect(summarizePeople(matchChecklists(list, 'harsh'))).toEqual([
      {
        id: 'harsh', name: 'Harsh Verma', fills: 2, reviews: 1, live: 3, runs: 3, lastRunAt: null,
        byFrequency: [{ recurrence: 'DAILY', count: 1 }, { recurrence: 'WEEKLY', count: 1 }, { recurrence: 'MONTHLY', count: 1 }],
      },
    ]);
  });
});

describe('suggest', () => {
  it('ranks people whose name starts with the text first, then checklists', () => {
    const got = suggest(list, 'ha');
    expect(got[0]).toEqual({ kind: 'person', id: 'harsh', name: 'Harsh Verma', count: 3 });
    expect(suggest(list, 'stock')).toEqual([{ kind: 'checklist', id: 'aaaaaaaaWEEKLY01', title: 'Weekly stock', recurrence: 'WEEKLY' }]);
    expect(suggest(list, '  ')).toEqual([]);
  });
});

describe('groupByFrequency', () => {
  it('puts daily before weekly before monthly', () => {
    const groups = groupByFrequency(matchChecklists(list, ''));
    expect(groups.map((g) => [g.recurrence, g.items.length])).toEqual([['DAILY', 2], ['WEEKLY', 1], ['MONTHLY', 1]]);
  });
});
