import { describe, expect, it } from 'vitest';
import { storesLabel } from './storesLabel';

const names = new Map([['a', 'Rohru'], ['b', 'Solan'], ['c', 'Rampur']]);

describe('storesLabel', () => {
  it('names one or two stores', () => {
    expect(storesLabel(['a'], names)).toBe('Rohru');
    expect(storesLabel(['a', 'b'], names)).toBe('Rohru and Solan');
  });
  it('counts three or more', () => expect(storesLabel(['a', 'b', 'c'], names)).toBe('3 stores'));
  it('counts when a name is not known', () => expect(storesLabel(['a', 'closed'], names)).toBe('2 stores'));
  it('says when there is none', () => expect(storesLabel([], names)).toBe('No store yet'));
});
