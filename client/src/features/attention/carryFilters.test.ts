import { describe, expect, it } from 'vitest';
import { carryFilters } from './carryFilters';

const TODAY = '2026-12-23';
const go = (from: Parameters<typeof carryFilters>[0], to: Parameters<typeof carryFilters>[1], query: string) =>
  Object.fromEntries(carryFilters(from, to, new URLSearchParams(query), TODAY));

describe('carryFilters', () => {
  it('keeps the store, department and period between By person and By checklist, and drops the search', () => {
    expect(go('person', 'checklist', 'store=s1&dept=d1&scope=month&back=-1&q=ravi')).toMatchObject({ by: 'checklist', storeId: 's1', departmentId: 'd1', period: 'month', offset: '-1' });
    expect(go('person', 'checklist', 'q=ravi')).not.toHaveProperty('q');
    expect(go('checklist', 'person', 'by=checklist&storeId=s1&departmentId=d1&period=week&offset=-2')).toMatchObject({ store: 's1', dept: 'd1', scope: 'week', back: '-2' });
  });

  it('writes the period out when it is the default of the tab being left', () => {
    expect(go('person', 'checklist', '')).toMatchObject({ period: 'month' });
    expect(go('checklist', 'person', 'by=checklist')).toMatchObject({ scope: 'week' });
  });

  it('lands on the current period when the other tab has no such view', () => {
    const quarter = go('checklist', 'person', 'by=checklist&period=quarter&offset=-3');
    expect(quarter).toMatchObject({ scope: 'month' });
    expect(quarter).not.toHaveProperty('back');
  });

  it('clears a store that was cleared on the tab being left', () => {
    expect(go('person', 'checklist', 'storeId=old')).not.toHaveProperty('storeId');
  });

  it('gives Compliance the same store and dates, never past today', () => {
    expect(go('person', 'compliance', 'store=s1&scope=month')).toEqual({ store: 's1', from: '2026-12-01', to: '2026-12-23' });
    expect(go('person', 'compliance', 'scope=month&back=-1')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(go('compliance', 'checklist', 'store=s1&from=2026-12-01')).toEqual({ by: 'checklist', storeId: 's1' });
  });
});
