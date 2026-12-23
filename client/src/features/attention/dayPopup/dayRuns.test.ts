import { describe, expect, it } from 'vitest';
import type { ChecklistInstance, ChecklistInstanceItem } from '../../../api/checklistInstances';
import { stepDay } from './dayCell';
import { itemsByNeed, runFactsOf, runsByNeed, runsOnDay } from './dayRuns';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const item = (id: string, order: number, over: Partial<ChecklistInstanceItem> = {}) =>
  ({ id, order, label: id, itemType: 'YES_NO', isDone: false, isNotApplicable: false, booleanAnswer: null, acceptableAnswers: ['YES'], images: [], ...over }) as unknown as ChecklistInstanceItem;
const run = (id: string, day: string, over: Partial<ChecklistInstance> = {}) =>
  ({
    id, title: id, recurrence: 'DAILY', opensTime: '09:30', cutoffTime: '18:30', verificationStatus: 'NOT_SUBMITTED',
    periodStart: `${day}T00:00:00.000Z`, periodEnd: new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString(),
    completedFirstAt: null, submittedAt: null, items: [item('a', 0), item('b', 1)], ...over,
  }) as unknown as ChecklistInstance;
const done = [item('a', 0, { isDone: true, booleanAnswer: 'YES' }), item('b', 1, { isDone: true, booleanAnswer: 'NO' })];

describe('runsOnDay', () => {
  it('files an overnight checklist under the morning it is due for a person, and under its start for a checklist', () => {
    const night = run('night', '2026-12-21', { opensTime: '20:00', cutoffTime: '08:00' });
    expect(runsOnDay([night], '2026-12-22', 'due')).toHaveLength(1);
    expect(runsOnDay([night], '2026-12-21', 'due')).toHaveLength(0);
    expect(runsOnDay([night], '2026-12-21', 'start')).toHaveLength(1);
  });
  it('leaves out one-time checklists, which the grid does not count', () => {
    expect(runsOnDay([run('once', '2026-12-21', { recurrence: 'ONE_TIME' })], '2026-12-21', 'due')).toHaveLength(0);
  });
  it('shows a whole-exhibition checklist on each of its days', () => {
    const show = run('show', '2026-12-20', { periodEnd: '2026-12-24T00:00:00.000Z', cutoffTime: null });
    expect(['2026-12-19', '2026-12-20', '2026-12-22', '2026-12-23', '2026-12-24'].map((d) => runsOnDay([show], d, 'start').length)).toEqual([0, 1, 1, 1, 0]);
  });
});

describe('runFactsOf', () => {
  it('says how late a checklist was filled', () => {
    const facts = runFactsOf(run('late', '2026-12-22', { items: done, completedFirstAt: '2026-12-22T15:40:00.000Z' }), NOW);
    expect(facts).toMatchObject({ filled: true, timingTone: 'late', short: 'Filled 2 h 40 min late', counts: { ok: 1, bad: 1, blank: 0 } });
  });
  it('tells an untouched miss from an unfinished one', () => {
    expect(runFactsOf(run('none', '2026-12-22'), NOW)).toMatchObject({ untouched: true, short: 'Not started', timing: 'Was due by 6:30 PM', timingTone: 'missed' });
    expect(runFactsOf(run('half', '2026-12-22', { items: [done[0], item('b', 1)] }), NOW)).toMatchObject({ untouched: false, short: 'Not finished' });
  });
  it('counts down while it can still be filled', () => {
    expect(runFactsOf(run('open', '2026-12-23'), NOW)).toMatchObject({ timingTone: 'plain', timing: 'Due by 6:30 PM, 1 h left' });
  });
});

describe('order and stepping', () => {
  it('puts wrong answers first, then blanks, then the emptiest run on top', () => {
    expect(itemsByNeed([item('ok', 0, { isDone: true, booleanAnswer: 'YES' }), item('blank', 1), item('bad', 2, { isDone: true, booleanAnswer: 'NO' })]).map((i) => i.id)).toEqual(['bad', 'blank', 'ok']);
    expect(runsByNeed([run('full', '2026-12-22', { items: done }), run('empty', '2026-12-22')]).map((r) => r.id)).toEqual(['empty', 'full']);
  });
  it('skips days with nothing due and stops at either end', () => {
    const cells = [{ date: '1', total: 1 }, { date: '2', total: 0 }, { date: '3', total: 2 }];
    const has = (c: { total: number }) => c.total > 0;
    expect(stepDay(cells, '3', -1, has)).toBe('1');
    expect(stepDay(cells, '1', -1, has)).toBeUndefined();
    expect(stepDay(cells, '3', 1, has)).toBeUndefined();
  });
});
