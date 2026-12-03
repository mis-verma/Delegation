import { describe, expect, it } from 'vitest';
import { MAX_EVENT_DAYS, rangeProblem, summariseRange } from './exhibitionRange';

const ALL = [0, 1, 2, 3, 4, 5, 6];

describe('summariseRange', () => {
  it('lists every day of a range inside one month', () => {
    const r = summariseRange('2026-12-05', '2026-12-09', ALL);
    expect(r.status).toBe('ok');
    expect(r.span).toBe(5);
    expect(r.runDays).toBe(5);
    expect(r.months).toHaveLength(1);
    expect(r.months[0].days).toEqual([5, 6, 7, 8, 9]);
  });

  it('splits a range that crosses a month and a year', () => {
    const r = summariseRange('2026-12-30', '2027-01-02', ALL);
    expect(r.months.map((m) => m.key)).toEqual(['2026-12', '2027-01']);
    expect(r.months.map((m) => m.days)).toEqual([[30, 31], [1, 2]]);
  });

  it('keeps only the picked weekdays', () => {
    // 5 Dec 2026 is a Saturday: Sat, Sun are picked, Mon to Wed are not.
    const r = summariseRange('2026-12-05', '2026-12-09', [6, 0]);
    expect(r.months[0].days).toEqual([5, 6]);
    expect(r.runDays).toBe(2);
    expect(r.span).toBe(5);
  });

  it('handles a single day and a leap day', () => {
    expect(summariseRange('2026-12-05', '2026-12-05', ALL).runDays).toBe(1);
    expect(summariseRange('2028-02-28', '2028-03-01', ALL).months.map((m) => m.days)).toEqual([[28, 29], [1]]);
  });

  it('reports each kind of bad input instead of throwing', () => {
    expect(summariseRange('', '2026-12-09', ALL).status).toBe('empty');
    expect(summariseRange('2026-12-05', '', ALL).status).toBe('empty');
    expect(summariseRange('2026-02-30', '2026-03-02', ALL).status).toBe('invalid');
    expect(summariseRange('nope', '2026-03-02', ALL).status).toBe('invalid');
    expect(summariseRange('2026-12-09', '2026-12-05', ALL).status).toBe('backwards');
    expect(summariseRange('2026-12-05', '2026-12-09', [4]).status).toBe('no-run-days');
    expect(summariseRange('2026-12-05', '2026-12-09', []).status).toBe('no-run-days');
  });

  it('refuses a range longer than the cap without walking it', () => {
    const r = summariseRange('2026-01-01', '2028-01-01', ALL);
    expect(r.status).toBe('too-long');
    expect(r.span).toBeGreaterThan(MAX_EVENT_DAYS);
    expect(r.months).toEqual([]);
  });

  it('accepts exactly the cap', () => {
    expect(summariseRange('2026-01-01', '2027-01-01', ALL).span).toBe(MAX_EVENT_DAYS);
    expect(summariseRange('2026-01-01', '2027-01-01', ALL).status).toBe('ok');
    expect(summariseRange('2026-01-01', '2027-01-02', ALL).status).toBe('too-long');
  });

  it('gives a message only for real problems', () => {
    expect(rangeProblem(summariseRange('2026-12-05', '2026-12-09', ALL))).toBeNull();
    expect(rangeProblem(summariseRange('', '', ALL))).toBeNull();
    expect(rangeProblem(summariseRange('2026-12-09', '2026-12-05', ALL))).toMatch(/before the start/);
  });
});
