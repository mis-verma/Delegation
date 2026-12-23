import { describe, expect, it } from 'vitest';
import { decidedCount, monthRange, monthsBack } from './decisionMonths';

describe('decision months', () => {
  it('walks back across a new year', () => {
    expect(monthsBack('2027-01-31', 3)).toEqual(['2027-01', '2026-12', '2026-11']);
  });

  it('covers every day of a month, leap years included', () => {
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('counts only the chosen result', () => {
    const day = { day: '2026-12-23', approved: 8, sentBack: 2 };
    expect([decidedCount(day), decidedCount(day, 'approved'), decidedCount(day, 'sent_back')]).toEqual([10, 8, 2]);
  });
});
