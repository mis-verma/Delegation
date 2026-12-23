import { describe, expect, it } from 'vitest';
import { changeText, previousWindow } from './previousWindow';

describe('previousWindow', () => {
  it('compares a running month with the same days of the one before', () => {
    expect(previousWindow('month', 0, '2026-12-23')).toEqual({ from: '2026-11-01', to: '2026-11-23' });
  });
  it('never runs past the end of a shorter month', () => {
    expect(previousWindow('month', 0, '2026-03-30')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });
  it('compares finished periods whole', () => {
    expect(previousWindow('month', -1, '2026-12-23')).toEqual({ from: '2026-10-01', to: '2026-10-31' });
  });
  it('compares a running week with the same weekdays', () => {
    expect(previousWindow('week', 0, '2026-12-23')).toEqual({ from: '2026-12-14', to: '2026-12-16' });
  });
});

describe('changeText', () => {
  it('says which way it moved', () => {
    expect(changeText(80.4, 76, 'month')).toBe('+4% vs last month');
    expect(changeText(70, 76, 'week')).toBe('−6% vs last week');
    expect(changeText(70.2, 70, 'week')).toBe('Same as last week');
    expect(changeText(null, 70, 'week')).toBeNull();
  });
});
