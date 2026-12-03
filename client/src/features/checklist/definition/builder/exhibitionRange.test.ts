import { describe, expect, it } from 'vitest';
import { BLANK_EXHIBITION, MAX_EVENT_DAYS, MAX_EXHIBITIONS, formatRangeDays, rangeProblem, rosterEnvelope, rosterProblem, rosterRowProblems, rosterRunDays, rosterToPayload, summariseRange, type ExhibitionDraft } from './exhibitionRange';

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

const row = (start: string, end: string, over: Partial<ExhibitionDraft> = {}): ExhibitionDraft => ({ ...BLANK_EXHIBITION, start, end, ...over });

describe('exhibition roster', () => {
  const december = [row('2026-12-25', '2026-12-28', { location: ' Nahan ', venue: 'Hotel Kabira', venueClass: 'C' }), row('2026-12-02', '2026-12-05', { location: 'Ghumarwin' }), row('2026-12-08', '2026-12-11')];

  it('accepts a sound roster in any order', () => {
    expect(rosterProblem(december)).toBeNull();
    expect(rosterRowProblems(december)).toEqual([null, null, null]);
  });

  it('flags the row that is incomplete, backwards, too long or overlapping', () => {
    expect(rosterRowProblems([row('', '')])[0]).toMatch(/first and the last/);
    expect(rosterRowProblems([row('2026-12-05', '2026-12-02')])[0]).toMatch(/before the start/);
    expect(rosterRowProblems([row('2026-01-01', '2027-01-02')])[0]).toMatch(/at most/);
    expect(rosterRowProblems([row('2026-12-02', '2026-12-05'), row('2026-12-05', '2026-12-08')])).toEqual([null, 'Shares a day with another exhibition.']);
    expect(rosterRowProblems([row('2026-12-02', '2026-12-05'), row('2026-12-06', '2026-12-08')])).toEqual([null, null]);
  });

  it('caps the roster', () => {
    const many = Array.from({ length: MAX_EXHIBITIONS + 1 }, (_, i) => { const k = new Date(Date.UTC(2026, 0, 1 + i * 3)).toISOString().slice(0, 10); return row(k, k); });
    expect(rosterProblem(many)).toMatch(/at most 60/);
  });

  it('finds the envelope from the sound rows only', () => {
    expect(rosterEnvelope(december)).toEqual({ start: '2026-12-02', end: '2026-12-28' });
    expect(rosterEnvelope([row('', '')])).toBeNull();
    expect(rosterEnvelope([row('2026-12-02', '2026-12-05'), row('', '')])).toEqual({ start: '2026-12-02', end: '2026-12-05' });
  });

  it('counts run days across the roster', () => {
    expect(rosterRunDays(december, [0, 1, 2, 3, 4, 5, 6])).toBe(12);
    expect(rosterRunDays([row('2026-12-07', '2026-12-13')], [1])).toBe(1);
  });

  it('sends rows in date order with trimmed, non-blank text', () => {
    expect(rosterToPayload(december)).toEqual([
      { start: '2026-12-02', end: '2026-12-05', location: 'Ghumarwin' },
      { start: '2026-12-08', end: '2026-12-11' },
      { start: '2026-12-25', end: '2026-12-28', location: 'Nahan', venue: 'Hotel Kabira', venueClass: 'C' },
    ]);
  });

  it('labels a range of days briefly', () => {
    expect(formatRangeDays('2026-12-02', '2026-12-05')).toMatch(/^2-5 /);
    expect(formatRangeDays('2026-12-30', '2027-01-02')).toMatch(/2027/);
    expect(formatRangeDays('2026-12-30', '2026-12-30')).toMatch(/^30 /);
    expect(formatRangeDays('', '')).toBe('');
  });
});
