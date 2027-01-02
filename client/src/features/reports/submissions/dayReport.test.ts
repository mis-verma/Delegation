import { describe, expect, it } from 'vitest';
import type { DayReportRun } from '../../../api/checklistInstances';
import { dayReportPath, daysAround, groupByDay } from './dayReport';

const days = ['2027-01-04', '2027-01-02', '2026-12-30'].map((day) => ({ day, responses: 1 }));

describe('daysAround', () => {
  it('steps to the nearest day with a response, over the empty ones', () => {
    expect(daysAround({ days, from: '2027-01-02', to: '2027-01-02' })).toEqual({ earlier: '2026-12-30', later: '2027-01-04' });
    expect(daysAround({ days, from: '2027-01-03', to: '2027-01-03' })).toEqual({ earlier: '2027-01-02', later: '2027-01-04' });
  });

  it('has nowhere to go at either end, or with no day at all', () => {
    expect(daysAround({ days, from: '2026-12-30', to: '2027-01-04' })).toEqual({ earlier: undefined, later: undefined });
    expect(daysAround({ days: [], from: null, to: null })).toEqual({});
  });
});

it('keeps the responses of a day together, in order', () => {
  const run = (id: string, day: string) => ({ id, day }) as DayReportRun;
  const groups = groupByDay([run('a', '2027-01-01'), run('b', '2027-01-02'), run('c', '2027-01-01')]);
  expect(groups.map(({ day, runs }) => [day, runs.map((r) => r.id)])).toEqual([['2027-01-01', ['a', 'c']], ['2027-01-02', ['b']]]);
});

it('opens on one day, or on the latest when none is given', () => {
  const entry = { definitionId: 'd1', storeId: 's1' };
  expect(dayReportPath(entry)).toBe('/checklists/day-report/d1?store=s1');
  expect(dayReportPath(entry, '2027-01-02')).toBe('/checklists/day-report/d1?store=s1&from=2027-01-02&to=2027-01-02');
});
