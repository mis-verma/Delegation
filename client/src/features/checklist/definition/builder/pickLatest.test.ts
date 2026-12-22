import { describe, expect, it } from 'vitest';
import { pickLatest } from './pickLatest';

describe('pickLatest', () => {
  it('keeps picks in the order they were made', () => {
    expect(pickLatest([4], [1, 4], 2)).toEqual([4, 1]);
  });

  it('swaps out the oldest pick when one too many is made', () => {
    expect(pickLatest([4, 1], [1, 3, 4], 2)).toEqual([1, 3]);
  });

  it('drops a pick that was tapped off', () => {
    expect(pickLatest([4, 1], [1], 2)).toEqual([1]);
  });
});
