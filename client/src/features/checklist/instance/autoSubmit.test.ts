import { describe, expect, it } from 'vitest';
import { autoSubmitAtOf } from './autoSubmit';

describe('autoSubmitAtOf', () => {
  it('is two hours after the last answer', () => {
    const at = autoSubmitAtOf([{ completedAt: '2026-12-11T09:00:00.000Z' }, { completedAt: '2026-12-11T10:30:00.000Z' }]);
    expect(at).toBe(Date.parse('2026-12-11T12:30:00.000Z'));
  });

  it('counts from a photo added after the last answer', () => {
    const at = autoSubmitAtOf([{ completedAt: '2026-12-11T09:00:00.000Z', images: [{ createdAt: '2026-12-11T11:00:00.000Z' }] }]);
    expect(at).toBe(Date.parse('2026-12-11T13:00:00.000Z'));
  });

  it('is null when nothing has been answered', () => {
    expect(autoSubmitAtOf([{ completedAt: null }])).toBeNull();
    expect(autoSubmitAtOf([])).toBeNull();
  });
});
