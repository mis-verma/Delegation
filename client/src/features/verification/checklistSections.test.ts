import { describe, expect, it } from 'vitest';
import { buildDepartmentSections, buildSections, reviewDayOf } from './checklistSections';
import { sortChecklistRows, type ChecklistRow } from './verificationModel';

const TODAY = '2026-12-07';

const day = (key: string, days = 1) => {
  const start = Date.parse(`${key}T00:00:00.000Z`);
  return { periodStart: new Date(start).toISOString(), periodEnd: new Date(start + days * 86_400_000).toISOString() };
};

const row = (id: string, dayKey: string, risk: Partial<ChecklistRow['risk']> = { clean: true }, waitingSince = 0) => ({
  id,
  dayKey,
  waitingSince,
  deadline: 0,
  instance: { rejectionCount: 0 },
  risk: { clean: false, criticalFailed: 0, needsAttention: false, compliance: 100, ...risk },
}) as unknown as ChecklistRow;

const ROWS = [
  row('today', '2026-12-07'),
  row('sat-clean', '2026-12-05'),
  row('sat-critical', '2026-12-05', { criticalFailed: 1, needsAttention: true }),
  row('yesterday', '2026-12-06', { needsAttention: true }),
];

const layout = (sort: 'oldest' | 'newest') =>
  buildSections(sortChecklistRows(ROWS, sort, 'date'), TODAY).map((s) => [s.key, s.rows.map((r) => r.id)]);

describe('reviewDayOf', () => {
  it('files a daily run under its own day, even when it was sent the next day', () => {
    expect(reviewDayOf({ ...day('2026-12-05'), submittedAt: '2026-12-06T08:00:00.000Z' })).toBe('2026-12-05');
  });

  it('files a longer run under the org day it was sent', () => {
    expect(reviewDayOf({ ...day('2026-11-30', 7), submittedAt: '2026-12-05T20:00:00.000Z' })).toBe('2026-12-06');
  });

  it('falls back to the first day when a longer run was never sent', () => {
    expect(reviewDayOf({ ...day('2026-11-30', 7), submittedAt: null })).toBe('2026-11-30');
  });
});

describe('buildSections', () => {
  it('puts the oldest day first, with the riskiest checklist on top of each day', () => {
    expect(layout('oldest')).toEqual([
      ['2026-12-05', ['sat-critical', 'sat-clean']],
      ['2026-12-06', ['yesterday']],
      ['2026-12-07', ['today']],
    ]);
  });

  it('puts the newest day first when sorting by newest', () => {
    expect(layout('newest').map(([key]) => key)).toEqual(['2026-12-07', '2026-12-06', '2026-12-05']);
  });

  it('puts the riskiest checklist first across days when grouping by department', () => {
    expect(sortChecklistRows(ROWS, 'oldest', 'department').map((r) => r.id)).toEqual(['sat-critical', 'yesterday', 'today', 'sat-clean']);
  });

  it('names near days and only offers clean checklists of that day for bulk approval', () => {
    const [saturday, yesterday, today] = buildSections(sortChecklistRows(ROWS, 'oldest', 'date'), TODAY);
    expect([saturday?.label, yesterday?.label, today?.label]).toEqual(['Saturday', 'Yesterday', 'Today']);
    expect(saturday?.cleanIds).toEqual(['sat-clean']);
    expect(saturday?.issues).toEqual({ critical: 1, attention: 0 });
    expect(yesterday?.cleanIds).toEqual([]);
  });
});

describe('buildDepartmentSections', () => {
  const placed = (id: string, deptId: string, storeId: string, clean: boolean) => {
    const base = row(id, TODAY, { clean, needsAttention: !clean });
    return { ...base, instance: { ...base.instance, storeId }, deptIds: [deptId], deptName: 'Sales', storeName: 'Solan' };
  };

  it('keeps departments apart by id, in queue order, with only its clean runs ready', () => {
    const sections = buildDepartmentSections([placed('a', 'd1', 's1', false), placed('b', 'd2', 's1', true), placed('c', 'd1', 's1', true)]);
    expect(sections.map((s) => [s.label, s.detail, s.rows.map((r) => r.id), s.cleanIds])).toEqual([
      ['Sales', 'Solan', ['a', 'c'], ['c']],
      ['Sales', 'Solan', ['b'], ['b']],
    ]);
  });
});
