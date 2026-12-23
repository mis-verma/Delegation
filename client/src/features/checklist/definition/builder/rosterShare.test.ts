import { describe, expect, it } from 'vitest';
import type { ExhibitionSibling } from '../../../../api/checklistDefinitions';
import { joinNames, rosterLabel, shareTargets } from './rosterShare';

const rohru = { start: '2026-12-20', end: '2026-12-27', location: 'Rohru', venue: '', venueClass: '' };
const rampur = { start: '2026-11-02', end: '2026-11-05', location: 'Rampur' };
const sibling = (over: Partial<ExhibitionSibling>): ExhibitionSibling => ({
  id: 'a', name: 'Closing check', isActive: true, hasRoster: !!over.exhibitionRanges, exhibitionRanges: null, storeIds: ['s1'], ...over,
});
const names = new Map([['s1', 'Rohru'], ['s2', 'Solan']]);
const targets = (...siblings: ExhibitionSibling[]) => shareTargets([rohru], siblings, ['s1'], (id) => names.get(id) ?? id);

describe('shareTargets', () => {
  it('leaves out a checklist that already has the same dates', () => {
    expect(targets(sibling({ exhibitionRanges: [{ start: rohru.start, end: rohru.end, location: 'Rohru' }] }))).toEqual([]);
  });

  it('suggests only checklists that already follow exhibitions, and lists them first', () => {
    const list = targets(sibling({ id: 'plain', name: 'Cash' }), sibling({ id: 'old', name: 'Stall', exhibitionRanges: [rampur] }));
    expect(list.map((t) => [t.id, t.suggested])).toEqual([['old', true], ['plain', false]]);
    expect(list[0].notes[0]).toContain('Rampur');
    expect(list[1].notes[0]).toContain('only on these dates');
  });

  it('warns when the change reaches another store or a switched-off checklist', () => {
    expect(targets(sibling({ storeIds: ['s1', 's2'], isActive: false }))[0].notes.slice(1)).toEqual(['Changes at Solan too', 'Switched off']);
  });
});

describe('labels', () => {
  it('names one exhibition by its place and counts more', () => {
    expect(rosterLabel([rohru])).toMatch(/^Rohru, /);
    expect(rosterLabel([rohru, { ...rohru, start: '2027-01-02', end: '2027-01-04' }])).toMatch(/^2 exhibitions, /);
  });
  it('joins store names in plain words', () => {
    expect([joinNames(['A']), joinNames(['A', 'B']), joinNames(['A', 'B', 'C'])]).toEqual(['A', 'A and B', 'A, B and C']);
  });
});
