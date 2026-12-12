import { describe, expect, it } from 'vitest';
import { formatRunDay, formatRunPeriod } from './submissionFormat';

describe('formatRunPeriod', () => {
  it('shows one date for a daily run, whose end is the next day', () => {
    expect(formatRunPeriod('2026-12-12T00:00:00.000Z', '2026-12-13T00:00:00.000Z')).toBe('12 Dec 2026');
  });

  it('shows the last day, not the day after, for a longer run', () => {
    expect(formatRunPeriod('2026-12-07T00:00:00.000Z', '2026-12-14T00:00:00.000Z')).toBe('7 Dec 2026 to 13 Dec 2026');
  });

  it('never ends before it starts', () => {
    expect(formatRunPeriod('2026-12-12T00:00:00.000Z', '2026-12-12T00:00:00.000Z')).toBe('12 Dec 2026');
  });
});

describe('formatRunDay', () => {
  it('reads a UTC-midnight run day the same in every time zone', () => {
    expect(formatRunDay('2026-12-12T00:00:00.000Z')).toBe('12 Dec 2026');
  });
});
