import { describe, expect, it } from 'vitest';
import { compactScheduleLabel } from './scheduleLabel';

const daily = (activeWeekdays: number[] | null, endDate: string | null = null) =>
  compactScheduleLabel({ recurrence: 'DAILY', activeWeekdays, occurrenceDays: null, endDate });

describe('compactScheduleLabel', () => {
  it('shortens a run of days', () => {
    expect(daily([1, 2, 3, 4, 5, 6])).toBe('Daily M-S');
    expect(daily([1, 2, 3, 4, 5])).toBe('Daily M-F');
    expect(daily([0, 2, 3, 4, 5, 6])).toBe('Daily Tu-Su');
  });
  it('lists days that are not in a row', () => expect(daily([1, 3, 5])).toBe('Daily M, W, F'));
  it('says only Daily when it runs every day', () => {
    expect(daily([0, 1, 2, 3, 4, 5, 6])).toBe('Daily');
    expect(daily(null)).toBe('Daily');
  });
  it('keeps the last day', () => expect(daily([1, 2, 3, 4, 5, 6], '2027-01-05T00:00:00.000Z')).toBe('Daily M-S until 5 Jan'));
  it('shows picked days', () => {
    expect(compactScheduleLabel({ recurrence: 'TWICE_WEEKLY', activeWeekdays: null, occurrenceDays: [4, 1] })).toBe('Twice a week M, Th');
    expect(compactScheduleLabel({ recurrence: 'TWICE_MONTHLY', activeWeekdays: null, occurrenceDays: [15, 1] })).toBe('Twice a month 1st, 15th');
    expect(compactScheduleLabel({ recurrence: 'MONTHLY', activeWeekdays: null, occurrenceDays: null })).toBe('Monthly');
  });
});
