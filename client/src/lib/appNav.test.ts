import { describe, expect, it } from 'vitest';
import { slideBetween } from './appNav';

describe('slideBetween', () => {
  it.each([
    ['/', '/tickets', 'forward'],
    ['/checklists', '/todo', 'back'],
    ['/admin/owner', '/admin', 'forward'],
    ['/admin/scores', '/admin', 'back'],
  ])('follows the order of the bottom bar: %s to %s', (from, to, slide) => {
    expect(slideBetween(from, to)).toBe(slide);
    expect(slideBetween(from, to, true)).toBe(slide);
  });

  it('opens a detail from the right and returns it', () => {
    expect(slideBetween('/checklists', '/checklists/run1')).toBe('forward');
    expect(slideBetween('/checklists/run1', '/checklists')).toBe('back');
  });

  it('treats a page beside the tabs as one step in', () => {
    expect(slideBetween('/', '/events')).toBe('forward');
    expect(slideBetween('/events', '/')).toBe('back');
    expect(slideBetween('/events', '/calendar')).toBe('forward');
    expect(slideBetween('/events', '/calendar', true)).toBe('back');
  });
});
