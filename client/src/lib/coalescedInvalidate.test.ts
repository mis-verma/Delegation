import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QueryClient } from '@tanstack/react-query';

// Tests run in Node: give tokenStore the bits of the browser it touches at import time.
vi.hoisted(() => {
  Object.assign(globalThis, { localStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }, window: { addEventListener: () => {} } });
});

import { createCoalescedInvalidator } from './coalescedInvalidate';

const setup = () => {
  const invalidateQueries = vi.fn(async () => undefined);
  const refresher = createCoalescedInvalidator({ invalidateQueries } as unknown as QueryClient, ['runs'], { waitMs: 300, maxWaitMs: 10_000 });
  return { invalidateQueries, refresher };
};

describe('createCoalescedInvalidator', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('refreshes at once for a single event', () => {
    const { invalidateQueries, refresher } = setup();
    refresher.schedule();
    vi.advanceTimersByTime(60_000);
    expect(invalidateQueries).toHaveBeenCalledTimes(1);
  });

  it('spaces refreshes out while events keep coming, and still catches the last one', () => {
    const { invalidateQueries, refresher } = setup();
    for (let i = 0; i < 300; i++) {
      refresher.schedule();
      vi.advanceTimersByTime(200);
    }
    const during = invalidateQueries.mock.calls.length;
    expect(during).toBeGreaterThan(5);
    expect(during).toBeLessThan(13);
    vi.advanceTimersByTime(10_000);
    expect(invalidateQueries).toHaveBeenCalledTimes(during + 1);
  });

  it('is quick again once things go quiet', () => {
    const { invalidateQueries, refresher } = setup();
    for (let i = 0; i < 50; i++) { refresher.schedule(); vi.advanceTimersByTime(200); }
    vi.advanceTimersByTime(30_000);
    invalidateQueries.mockClear();
    refresher.schedule();
    refresher.schedule();
    vi.advanceTimersByTime(300);
    expect(invalidateQueries).toHaveBeenCalledTimes(2);
  });
});
