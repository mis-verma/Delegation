import { describe, expect, it } from 'vitest';
import { ruleText, withPending, type NaPlace } from './naPlace';

const place: NaPlace = { id: 'a', name: 'Sales', isActive: true, naAllowed: false, commentRequired: true };

describe('withPending', () => {
  it('shows a change that is still being saved, the latest one last', () => {
    const on = { departmentIds: ['a', 'b'], storeIds: [], naAllowed: true };
    expect(withPending(place, 'department', [on]).naAllowed).toBe(true);
    expect(withPending(place, 'department', [on, { ...on, naAllowed: false }]).naAllowed).toBe(false);
    expect(withPending(place, 'department', [on, { departmentIds: ['a'], storeIds: [], naCommentRequired: false }])).toMatchObject({ naAllowed: true, commentRequired: false });
  });

  it('ignores changes to other places, and to a store with the same id', () => {
    expect(withPending(place, 'department', [{ departmentIds: ['b'], storeIds: ['a'], naAllowed: true }])).toEqual(place);
  });
});

describe('ruleText', () => {
  it('says nothing about the reason while N/A is off', () => {
    expect(ruleText(place)).toBe('N/A off');
    expect(ruleText({ ...place, naAllowed: true })).toBe('N/A on, must say why');
    expect(ruleText({ ...place, naAllowed: true, commentRequired: false })).toBe('N/A on, no reason asked');
  });
});
