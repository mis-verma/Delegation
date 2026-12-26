import { describe, expect, it } from 'vitest';
import { cadenceOf, groupQuestions, questionHref } from './questionView';
import type { ChecklistInstance } from '../../../api/checklistInstances';

const run = (id: string, recurrence: ChecklistInstance['recurrence'], items: { id: string; label: string; isDone?: boolean; isNotApplicable?: boolean }[]) =>
  ({
    id,
    recurrence,
    items: items.map((i) => ({ isDone: false, isNotApplicable: false, ...i })),
  }) as unknown as ChecklistInstance;

describe('cadenceOf', () => {
  it('matches the server cadence tabs', () => {
    expect(cadenceOf('TWICE_WEEKLY')).toBe('WEEKLY');
    expect(cadenceOf('TWICE_MONTHLY')).toBe('MONTHLY');
    expect(cadenceOf('QUARTERLY')).toBe('QUARTERLY');
    expect(cadenceOf('YEARLY')).toBe('YEARLY');
    expect(cadenceOf('ONE_TIME')).toBe('OTHER');
  });
});

describe('groupQuestions', () => {
  const groups = groupQuestions(
    [
      run('m1', 'MONTHLY', [{ id: 'a', label: 'GST filed', isDone: true }]),
      run('d1', 'DAILY', [{ id: 'b', label: 'Cash tallied' }, { id: 'c', label: 'Bank deposit', isNotApplicable: true }]),
      run('w1', 'TWICE_WEEKLY', [{ id: 'd', label: 'Vendor dues' }]),
      run('d2', 'DAILY', [{ id: 'e', label: 'Petty cash' }]),
    ],
    () => 0,
  );

  it('orders groups Daily, Weekly, Monthly and leaves out empty ones', () => {
    expect(groups.map((g) => g.key)).toEqual(['DAILY', 'WEEKLY', 'MONTHLY']);
  });

  it('keeps run and question order and counts what is still open', () => {
    const daily = groups[0]!;
    expect(daily.rows.map((r) => r.label)).toEqual(['Cash tallied', 'Bank deposit', 'Petty cash']);
    expect(daily.open).toBe(2);
    expect(daily.rows[1]!.answered).toBe(true);
    expect(groups[2]!.open).toBe(0);
  });

  it('links to the run scrolled to the question', () => {
    expect(questionHref({ instanceId: 'd1', itemId: 'b' })).toBe('/checklists/d1?question=b');
  });
});
