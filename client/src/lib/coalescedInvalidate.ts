import type { QueryClient } from '@tanstack/react-query';
import { SCORE_CACHE_KEYS } from './queryHelpers';

interface RefreshPace {
  /** Gap after a refresh. It doubles while events keep coming and drops back once they stop. */
  waitMs: number;
  maxWaitMs: number;
  /** Random extra wait, so every open screen does not ask the server at the same moment. */
  jitterMs?: number;
}

export const LIST_REFRESH: RefreshPace = { waitMs: 300, maxWaitMs: 10_000, jitterMs: 1000 };
export const HEAVY_REFRESH: RefreshPace = { waitMs: 3000, maxWaitMs: 30_000, jitterMs: 3000 };

/** Turns a stream of live events into a few refreshes: quick after one event, spaced out during a rush. */
export const createCoalescedInvalidator = (
  queryClient: QueryClient,
  queryKey: readonly unknown[],
  { waitMs, maxWaitMs, jitterMs = 0 }: RefreshPace,
) => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let leading = false;
  let pending = false;
  let gap = waitMs;

  const spread = () => (jitterMs > 0 ? Math.random() * jitterMs : 0);

  const fire = () => {
    void queryClient.invalidateQueries({ queryKey });
    timer = setTimeout(() => {
      timer = null;
      if (!pending) {
        gap = waitMs;
        return;
      }
      pending = false;
      gap = Math.min(gap * 2, maxWaitMs);
      fire();
    }, gap + spread());
  };

  return {
    schedule: () => {
      if (leading) return;
      if (timer) {
        pending = true;
        return;
      }
      if (jitterMs <= 0) {
        fire();
        return;
      }
      leading = true;
      timer = setTimeout(() => {
        leading = false;
        fire();
      }, spread());
    },
    cancel: () => {
      if (timer) clearTimeout(timer);
      timer = null;
      leading = false;
      pending = false;
      gap = waitMs;
    },
  };
};

export const createScoreCacheInvalidator = (queryClient: QueryClient) => {
  const parts = SCORE_CACHE_KEYS.map((key) => createCoalescedInvalidator(queryClient, key, HEAVY_REFRESH));
  return {
    schedule: () => parts.forEach((p) => p.schedule()),
    cancel: () => parts.forEach((p) => p.cancel()),
  };
};
