import { describe, expect, it } from 'vitest';
import { parseTimeText } from './timeText';

describe('parseTimeText', () => {
  it.each([
    ['6 pm', 18, 0],
    ['6:45pm', 18, 45],
    ['12 am', 0, 0],
    ['12pm', 12, 0],
    ['9a', 9, 0],
    ['18:45', 18, 45],
    ['1845', 18, 45],
    ['06:30', 6, 30],
    ['6', 18, 0],
    ['9', 9, 0],
    [' 10.15 AM ', 10, 15],
  ])('reads %s', (text, hour, minute) => {
    expect(parseTimeText(text)).toEqual({ hour, minute });
  });

  it.each(['', 'soon', '25', '13 pm', '0 am', '9:75', '123456'])('refuses %s', (text) => {
    expect(parseTimeText(text)).toBeNull();
  });
});
