import { describe, expect, it } from 'vitest';
import { parseDaySpan, parseRosterText } from './rosterPaste';

const SHEET = [
  'Location\tVenue\tMonth\tClass\tDates',
  'Ghumarwin\tJagan Palace,Dakri Chowk\tDecember\tC\t2-5 Dec',
  'Manali\tHotel Kunzum Hptdc\tDecember\tA\t8-11 Dec',
  'Kullu\tHotel Shobhla Royal\tDecember\tA\t14-17 Dec',
  'Paonta Sahib\tHotel Yamuna Hptdc\tDecember\tC\t20-23 Dec',
  'Nahan\tHotel Kabira\tDecember\tC\t25-28 Dec',
].join('\n');

describe('parseDaySpan', () => {
  it('reads a range inside one month', () => {
    expect(parseDaySpan('2-5 Dec', 2026)).toEqual({ start: '2026-12-02', end: '2026-12-05' });
    expect(parseDaySpan('25 – 28 December', 2026)).toEqual({ start: '2026-12-25', end: '2026-12-28' });
  });

  it('reads a range across months and rolls the year', () => {
    expect(parseDaySpan('30 Dec - 2 Jan', 2026)).toEqual({ start: '2026-12-30', end: '2027-01-02' });
    expect(parseDaySpan('30 Dec 2026 to 2 Jan 2027', 2020)).toEqual({ start: '2026-12-30', end: '2027-01-02' });
  });

  it('reads a single day and takes a missing month from the fallback', () => {
    expect(parseDaySpan('8 Dec', 2026)).toEqual({ start: '2026-12-08', end: '2026-12-08' });
    expect(parseDaySpan('8-11', 2026, 12)).toEqual({ start: '2026-12-08', end: '2026-12-11' });
  });

  it('rejects text that is not a date range or not a real day', () => {
    expect(parseDaySpan('Hotel Kabira', 2026)).toBeNull();
    expect(parseDaySpan('30-31 Feb', 2026)).toBeNull();
    expect(parseDaySpan('8-11', 2026)).toBeNull();
  });
});

describe('parseRosterText', () => {
  it('reads the whole December roster, header and all', () => {
    const { rows, skipped } = parseRosterText(SHEET, 2026);
    expect(skipped).toEqual([]);
    expect(rows).toHaveLength(5);
    expect(rows[0]).toEqual({ start: '2026-12-02', end: '2026-12-05', location: 'Ghumarwin', venue: 'Jagan Palace,Dakri Chowk', venueClass: 'C' });
    expect(rows[4]).toEqual({ start: '2026-12-25', end: '2026-12-28', location: 'Nahan', venue: 'Hotel Kabira', venueClass: 'C' });
  });

  it('works without a header, a month column or a class', () => {
    const { rows } = parseRosterText('Manali\tHotel Kunzum Hptdc\t8-11 Dec\n\nKullu\tHotel Shobhla Royal\t14-17 Dec', 2026);
    expect(rows.map((r) => [r.location, r.venueClass, r.start])).toEqual([['Manali', '', '2026-12-08'], ['Kullu', '', '2026-12-14']]);
  });

  it('accepts bar-separated columns and Windows line ends', () => {
    expect(parseRosterText('Nahan | Hotel Kabira | C | 25-28 Dec\r\n', 2026).rows).toHaveLength(1);
  });

  it('skips and explains lines it cannot read', () => {
    const { rows, skipped } = parseRosterText('Ghumarwin\tJagan Palace\tC\t2-5 Dec\nNahan Hotel Kabira\nKullu\tHotel\tC\tsoon', 2026);
    expect(rows).toHaveLength(1);
    expect(skipped.map((s) => s.line)).toEqual([2, 3]);
  });

  it('returns nothing for empty text', () => {
    expect(parseRosterText('  \n', 2026)).toEqual({ rows: [], skipped: [] });
  });
});
