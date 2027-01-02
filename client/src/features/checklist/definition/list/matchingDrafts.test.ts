import { describe, expect, it } from 'vitest';
import type { Draft } from '../../../../api/drafts';
import { matchingDrafts, type DraftScope } from './matchingDrafts';

const make = (id: string, title: string, payload: Record<string, unknown> = {}, createdAt = '2026-12-20T05:00:00.000Z'): Draft =>
  ({ id, kind: 'CHECKLIST', title, payload, createdAt, updatedAt: createdAt });

const drafts = [
  make('a', 'Uniform Audit', { recurrence: 'DAILY', storeIds: ['s1'], assigneeIds: ['u1'] }),
  make('b', 'Untitled checklist', {}, '2026-12-28T05:00:00.000Z'),
];
const ids = (scope: DraftScope) => matchingDrafts(drafts, scope).map((d) => d.id);

describe('matchingDrafts', () => {
  it('keeps every draft when nothing is filtered', () => expect(ids({})).toEqual(['a', 'b']));
  it('finds a draft by its name', () => expect(ids({ search: ' uniform ' })).toEqual(['a']));
  it('finds a draft by its store or the person picked on it', () => {
    const names = { storeNames: new Map([['s1', 'Solan']]), peopleNames: new Map([['u1', 'Ravi Sharma']]) };
    for (const search of ['ravi', 'SOLAN']) expect(matchingDrafts(drafts, { search }, names).map((d) => d.id)).toEqual(['a']);
    expect(matchingDrafts(drafts, { search: 'meena' }, names)).toEqual([]);
  });
  it('follows the filters, also for a draft that has nothing picked yet', () => {
    expect(ids({ recurrence: 'DAILY' })).toEqual(['a']);
    expect(ids({ storeId: 's1' })).toEqual(['a']);
    expect(ids({ assigneeId: 'u2' })).toEqual([]);
    expect(ids({ departmentId: 'd1' })).toEqual([]);
    expect(ids({ createdFrom: '2026-12-27T18:30:00.000Z' })).toEqual(['b']);
  });
});
