/**
 * Lets many callers share one run. The first call runs at once; calls within `gapMs` of the last run wait for a
 * single run at the end of the gap, and all of them resolve when it does.
 */
export const createSharedRun = (run: () => Promise<unknown>, gapMs: number) => {
  let nextAt = 0;
  let waiting: Promise<void> | null = null;

  const start = async () => {
    nextAt = Date.now() + gapMs;
    await run();
  };

  return (): Promise<void> => {
    if (waiting) return waiting;
    const delay = nextAt - Date.now();
    if (delay <= 0) return start();
    waiting = new Promise<void>((resolve) => { setTimeout(resolve, delay); }).then(() => {
      waiting = null;
      return start();
    });
    return waiting;
  };
};
