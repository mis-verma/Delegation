const PER_MINUTE = 180;
const PARALLEL = 4;

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

export interface PacedResult<T> {
  ok: T[];
  failed: T[];
}

/** Runs a big batch a few at a time, slowly enough to stay under the server's limit. `apiFetch` waits out a refusal. */
export const runPaced = async <T>(items: readonly T[], task: (item: T) => Promise<unknown>, onProgress?: (done: number) => void): Promise<PacedResult<T>> => {
  const gap = 60_000 / PER_MINUTE;
  const ok: T[] = [];
  const failed: T[] = [];
  let next = 0;
  let nextStart = 0;

  const takeSlot = async () => {
    const now = Date.now();
    const at = Math.max(now, nextStart);
    nextStart = at + gap;
    if (at > now) await sleep(at - now);
  };

  const worker = async () => {
    while (next < items.length) {
      const item = items[next++] as T;
      await takeSlot();
      try {
        await task(item);
        ok.push(item);
      } catch {
        failed.push(item);
      }
      onProgress?.(ok.length + failed.length);
    }
  };

  await Promise.all(Array.from({ length: Math.min(PARALLEL, items.length) }, worker));
  return { ok, failed };
};
