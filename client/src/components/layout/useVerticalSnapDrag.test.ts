import { describe, expect, it } from 'vitest';
import { nearestStop, stopsFor } from './useVerticalSnapDrag';

describe('stopsFor', () => {
  it('spreads three stops from the resting place to the top', () => {
    expect(stopsFor(400)).toEqual([0, 200, 400]);
  });

  it('collapses to the resting place when there is no room', () => {
    expect(stopsFor(-50)).toEqual([0, 0, 0]);
  });
});

describe('nearestStop', () => {
  const stops = [0, 200, 400];

  it('settles on the closest stop', () => {
    expect(nearestStop(80, stops)).toBe(0);
    expect(nearestStop(150, stops)).toBe(1);
    expect(nearestStop(390, stops)).toBe(2);
  });

  it('lets a flick carry past the end stops without going out of range', () => {
    expect(nearestStop(-120, stops)).toBe(0);
    expect(nearestStop(900, stops)).toBe(2);
  });
});
