import { describe, expect, it } from 'vitest';
import { formatRunDay, formatRunPeriod, submissionResult } from './submissionFormat';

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

describe('submissionResult', () => {
  const rules = { compliancePct: 75, compliant: 3, scored: 4 };

  it('shows the marks an audit scored', () => {
    expect(submissionResult({ ...rules, scoringMode: 'POINTS', pointsEarned: 12, pointsMax: 15, pointsPct: 80 }))
      .toEqual({ audit: true, pct: 80, detail: '12 / 15 marks', count: '12 / 15' });
  });

  it('has no audit score when nothing on the run is worth points', () => {
    expect(submissionResult({ ...rules, scoringMode: 'POINTS', pointsEarned: 0, pointsMax: 0, pointsPct: null }))
      .toMatchObject({ audit: true, pct: null, count: '-' });
  });

  it('shows compliance for every other checklist', () => {
    expect(submissionResult({ ...rules, scoringMode: 'RULE' })).toEqual({ audit: false, pct: 75, detail: '3 / 4 right', count: '3 / 4' });
    expect(submissionResult({ ...rules, compliancePct: null, scored: 0 })).toMatchObject({ audit: false, pct: null, count: '-' });
  });
});
