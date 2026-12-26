import { describe, expect, it } from 'vitest';
import { formatDueShort, formatShortDue } from './checklistDisplay';

const run = (o: Partial<Parameters<typeof formatDueShort>[0]> = {}) => ({
  recurrence: 'DAILY' as const, periodStart: '2026-12-22T00:00:00.000Z', periodEnd: '2026-12-23T00:00:00.000Z', opensTime: '09:00', cutoffTime: '19:30', ...o,
});

describe('formatDueShort', () => {
  it('gives only the time when the run is due on the day the card already shows', () => {
    expect(formatDueShort(run())).toBe('7:30 PM');
  });

  it('keeps the day when the deadline falls on the next morning', () => {
    expect(formatDueShort(run({ opensTime: '18:00', cutoffTime: '08:00' }))).toMatch(/23 Dec.*8:00 AM/i);
  });

  it('keeps the day when the run covers several days', () => {
    expect(formatDueShort(run({ periodEnd: '2026-12-25T00:00:00.000Z' }))).toMatch(/22 Dec.*7:30 PM/i);
  });

  it('says nothing without a cut-off time', () => {
    expect(formatDueShort(run({ cutoffTime: null }))).toBeNull();
  });
});

describe('formatShortDue', () => {
  const now = new Date(2026, 11, 26, 10, 0).getTime();

  it('names the last day for one that closes at midnight', () => {
    expect(formatShortDue(new Date(2026, 11, 29, 0, 0).getTime(), now)).toBe('28 Dec');
    expect(formatShortDue(new Date(2026, 11, 27, 0, 0).getTime(), now)).toBe('today');
  });

  it('gives the time today and the day later', () => {
    expect(formatShortDue(new Date(2026, 11, 26, 18, 30).getTime(), now)).toBe('6:30 PM');
    expect(formatShortDue(new Date(2026, 11, 28, 18, 30).getTime(), now)).toBe('28 Dec');
  });
});
