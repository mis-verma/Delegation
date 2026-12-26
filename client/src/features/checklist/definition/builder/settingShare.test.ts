import { describe, expect, it } from 'vitest';
import type { ChecklistSibling } from '../../../../api/checklistDefinitions';
import type { Department } from '../../../../api/departments';
import { BLANK_SNAPSHOT, type BuilderSnapshot } from './builderModel';
import { settingChanges, shareTree } from './settingShare';

const edit = (patch: Partial<BuilderSnapshot>, from: Partial<BuilderSnapshot> = {}) => {
  const before = { ...BLANK_SNAPSHOT, ...from };
  return settingChanges(before, { ...before, ...patch });
};

describe('settingChanges', () => {
  it('names each shared setting that changed, in words', () => {
    expect(edit({ cutoffTime: '19:00', reviewerIds: ['a', 'b'], responseMode: 'PER_USER' }).map((c) => c.setting)).toEqual(['times', 'responseMode', 'reviewers']);
    expect(edit({ cutoffTime: '19:00' })[0].text).toBe('Open 9:30 AM to 7:00 PM, late until 9:00 PM');
  });

  it('leaves out what stays each checklist\'s own, and a new order of the same people', () => {
    expect(edit({ name: 'New name', storeIds: ['s1'], assigneeIds: ['u1'] })).toEqual([]);
    expect(edit({ reviewerIds: ['b', 'a'] }, { reviewerIds: ['a', 'b'] })).toEqual([]);
  });

  it('offers nothing once the checklist repeats differently', () => {
    expect(edit({ recurrence: 'WEEKLY', reviewerIds: ['a'] })).toEqual([]);
  });

  it('shares days early and late only where they are used', () => {
    expect(edit({ earlyDays: 5 })).toEqual([]);
    expect(edit({ earlyDays: 1, lateDays: 3 }, { recurrence: 'WEEKLY', earlyDays: 0, lateDays: 0 })[0].text).toBe('Fill from 1 day before to 3 days after');
  });

  it('shares staying open in place of the days, and no critical mark with it', () => {
    const weekly = { recurrence: 'WEEKLY' as const };
    expect(edit({ staysOpen: true, isCritical: true, earlyDays: 1 }, weekly)).toEqual([{ setting: 'dayWindow', text: 'Stays open until done' }]);
    expect(edit({ staysOpen: true }, { recurrence: 'YEARLY' })).toEqual([]);
  });

  it('shares the critical mark on weekly and longer checklists, and the days only while it is on', () => {
    const weekly = { recurrence: 'WEEKLY' as const };
    expect(edit({ isCritical: true })).toEqual([]);
    expect(edit({ isCritical: true, headGraceDays: 7 }, weekly)).toEqual([{ setting: 'critical', text: 'Critical, the head gets 7 extra days' }]);
    expect(edit({ headGraceDays: 7 }, weekly)).toEqual([]);
  });
});

const department = (id: string, shortName: string, storeId: string | null, storeName = ''): Department =>
  ({ id, shortName, name: storeId ? `${shortName} · ${storeName}` : shortName, storeId, isActive: true });
const checklist = (id: string, name: string, storeIds: string[], departmentIds: string[]): ChecklistSibling => ({ id, name, isActive: true, storeIds, departmentIds });

const source = {
  stores: [{ id: 's1', name: 'Rohru' }, { id: 's2', name: 'Solan' }, { id: 's3', name: 'Theog' }],
  departments: [department('d1', 'Sales', 's1', 'Rohru'), department('d2', 'Accounts', 's1', 'Rohru'), department('d3', 'Sales', 's2', 'Solan')],
  siblings: [checklist('a', 'Opening', ['s1', 's2'], ['d1', 'd2', 'd3']), checklist('b', 'Closing', ['s1'], ['d1']), checklist('c', 'Closing', ['s2'], [])],
  ownStoreIds: ['s2'],
  query: '',
};
const outline = (query = '') => shareTree({ ...source, query }).map((s) => [s.name, s.checklistIds, s.departments.map((d) => [d.name, d.checklists.map((c) => c.id)])]);

describe('shareTree', () => {
  it('puts checklists under their store and department, the edited store first, counting each once', () => {
    expect(outline()).toEqual([
      ['Solan', ['a', 'c'], [['Sales', ['a']], ['No department yet', ['c']]]],
      ['Rohru', ['a', 'b'], [['Accounts', ['a']], ['Sales', ['a', 'b']]]],
    ]);
  });

  it('finds a department inside one store', () => {
    expect(outline('accounts rohru')).toEqual([['Rohru', ['a'], [['Accounts', ['a']]]]]);
  });
});
