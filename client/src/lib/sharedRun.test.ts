import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSharedRun } from './sharedRun';

describe('createSharedRun', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('runs the first call at once and shares one run between the calls that follow', async () => {
    const run = vi.fn(async () => undefined);
    const call = createSharedRun(run, 1000);
    await call();
    expect(run).toHaveBeenCalledTimes(1);
    const later = [call(), call(), call()];
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    await Promise.all(later);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('runs at once again after a quiet gap', async () => {
    const run = vi.fn(async () => undefined);
    const call = createSharedRun(run, 1000);
    await call();
    await vi.advanceTimersByTimeAsync(1500);
    await call();
    expect(run).toHaveBeenCalledTimes(2);
  });
});
