import { describe, expect, it } from 'vitest';
import type { ChecklistDefinition } from '../../../../api/checklistDefinitions';
import { buildDefinitionIndex, matchDefinitions, normalizeTerm } from './searchDefinitions';

const make = (id: string, name: string, over: Partial<ChecklistDefinition> = {}) =>
  ({ id, name, storeIds: ['s1'], assigneeIds: ['u1'], isActive: true, recurrence: 'DAILY', ...over }) as ChecklistDefinition;

const index = buildDefinitionIndex(
  [
    make('a', 'Accounts Head - Daily', { scoringMode: 'POINTS' }),
    make('b', 'Gold tally', { recurrence: 'WEEKLY', storeIds: ['s2'], assigneeIds: ['u2'], isActive: false }),
    make('c', 'Account opening', { assigneeIds: [], isActive: false }),
    make('d', 'Old store check', { storeIds: ['gone'], assigneeIds: ['left'] }),
  ],
  new Map([['s1', 'Solan'], ['s2', 'Rohru']]),
  new Map([['u1', 'Ravi Sharma'], ['u2', 'Meena Verma']]),
);
const ids = (search: string, status: Parameters<typeof matchDefinitions>[2] = 'all') =>
  matchDefinitions(index, normalizeTerm(search), status).rows.map((d) => d.id);

describe('matchDefinitions', () => {
  it('finds by name, store and person in any letter case', () => {
    expect(ids('ACCOUNT')).toEqual(['a', 'c']);
    expect(ids(' rohru ')).toEqual(['b']);
    expect(ids('ravi sh')).toEqual(['a']);
  });
  it('never matches across two fields', () => expect(ids('daily solan')).toEqual([]));
  it('keeps everything, in order, when nothing is typed', () => expect(ids('  ')).toEqual(['a', 'b', 'c', 'd']));
  it('narrows the rows to one status and still counts them all', () => {
    expect(matchDefinitions(index, 'account', 'draft')).toMatchObject({ rows: [{ id: 'c' }], counts: { all: 2, active: 1, draft: 1, paused: 0, audit: 1 } });
    expect(ids('', 'paused')).toEqual(['b']);
    expect(ids('', 'audit')).toEqual(['a']);
  });
  it('narrows to one repeat, and counts each way of repeating in the chosen status', () => {
    expect(matchDefinitions(index, '', 'all', 'WEEKLY')).toMatchObject({ rows: [{ id: 'b' }], counts: { all: 1, active: 0, paused: 1 }, repeats: { DAILY: 3, WEEKLY: 1 } });
    expect(matchDefinitions(index, '', 'active', 'WEEKLY')).toMatchObject({ rows: [], repeats: { DAILY: 2 } });
  });
});
