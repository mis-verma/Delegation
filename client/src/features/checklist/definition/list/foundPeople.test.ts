import { describe, expect, it } from 'vitest';
import { foundLabel, foundPeople } from './foundPeople';

const people = new Map([['a', { name: 'Ravi Sharma' }], ['b', { name: 'Meena Verma' }], ['c', { name: 'Ravi Kumar' }]]);
const label = (term: string) => foundLabel(foundPeople(['b', 'a', 'c', 'left'], people, term), people);

describe('foundPeople', () => {
  it('names the assigned person the search found, and counts the others', () => {
    expect(label('meena')).toBe('Meena Verma');
    expect(label('ravi')).toBe('Ravi Sharma +1');
  });
  it('says nothing when no person was found or nothing is typed', () => {
    expect(label('gold')).toBeNull();
    expect(label('')).toBeNull();
    expect(foundLabel(foundPeople(['a'], undefined, 'ravi'), undefined)).toBeNull();
  });
});
