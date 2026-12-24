import { describe, expect, it } from 'vitest';
import { screenGap } from './screenGap';

const at = (screenWidth: number, screenHeight: number, innerWidth: number, innerHeight: number) =>
  screenGap({ screenWidth, screenHeight, innerWidth, innerHeight });

describe('screenGap', () => {
  it('reads the strip an iPhone leaves under the page', () => {
    expect(at(402, 874, 402, 812)).toBe(62);
    expect(at(390, 844, 390, 797)).toBe(47);
  });

  it('is zero when the page fills the screen or the phone is held sideways', () => {
    expect(at(402, 874, 402, 874)).toBe(0);
    expect(at(402, 874, 874, 402)).toBe(0);
  });

  it('cannot tell while the keyboard is up or the window is narrower than the screen', () => {
    expect(at(402, 874, 402, 520)).toBeNull();
    expect(at(1024, 1366, 507, 1366)).toBeNull();
  });
});
