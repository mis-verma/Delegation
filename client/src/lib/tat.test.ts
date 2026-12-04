import { describe, expect, it } from 'vitest';
import { tatState } from './tat';

const now = new Date('2026-12-04T12:00:00').getTime();

describe('tatState', () => {
  it('has no TAT without a deadline', () => {
    expect(tatState({ dueAt: null, now }).state).toBe('none');
  });
  it('tracks open work', () => {
    expect(tatState({ dueAt: '2026-12-06T10:00:00', now }).state).toBe('on_track');
    expect(tatState({ dueAt: '2026-12-04T18:00:00', now }).state).toBe('due_today');
    expect(tatState({ dueAt: '2026-12-04T09:00:00', now })).toEqual({ state: 'late', daysOver: 0 });
    expect(tatState({ dueAt: '2026-12-02T09:00:00', now })).toEqual({ state: 'late', daysOver: 2 });
  });
  it('scores finished work against the deadline', () => {
    expect(tatState({ dueAt: '2026-12-03T09:00:00', doneAt: '2026-12-03T08:00:00', done: true, now }).state).toBe('done_on_time');
    expect(tatState({ dueAt: '2026-12-03T09:00:00', doneAt: '2026-12-05T08:00:00', done: true, now })).toEqual({ state: 'done_late', daysOver: 2 });
  });
});
