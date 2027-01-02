import wasmUrl from 'virtual:writing-checker';
import type { RawIssue } from './issues';
import type { CheckerReply, CheckerRequest } from './checker.worker';

/** Nobody has typed for this long: the memory goes back, and the checker comes from the cache next time. */
const IDLE_MS = 2 * 60_000;

interface Connection {
  saveData?: boolean;
  effectiveType?: string;
}

/** Slow or paid-by-the-megabyte connections and phones with little memory (the checker takes about 200 MB) keep the browser's own spelling help instead. */
export const canCheckWriting = (): boolean => {
  const { connection, deviceMemory } = navigator as Navigator & { connection?: Connection; deviceMemory?: number };
  return typeof Worker !== 'undefined'
    && typeof WebAssembly !== 'undefined'
    && typeof DecompressionStream !== 'undefined'
    && !connection?.saveData
    && !/2g/.test(connection?.effectiveType ?? '')
    && (deviceMemory ?? 4) >= 4;
};

interface Running {
  worker: Worker;
  ready: Promise<boolean>;
  waiting: Map<number, (issues: RawIssue[]) => void>;
}

let running: Running | null = null;
let failed = false;
let idleTimer = 0;
let lastId = 0;

const stop = () => {
  running?.worker.terminate();
  running?.waiting.forEach((done) => done([]));
  running = null;
};

const launch = (): Running => {
  const worker = new Worker(new URL('./checker.worker.ts', import.meta.url), { type: 'module' });
  const waiting: Running['waiting'] = new Map();
  const ready = new Promise<boolean>((resolve) => {
    const fail = () => {
      failed = true;
      stop();
      resolve(false);
    };
    worker.onerror = fail;
    worker.onmessage = ({ data }: MessageEvent<CheckerReply>) => {
      if (data.type === 'ready') resolve(true);
      else if (data.type === 'failed') fail();
      else {
        waiting.get(data.id)?.(data.issues);
        waiting.delete(data.id);
      }
    };
  });
  worker.postMessage({ type: 'start', url: wasmUrl } satisfies CheckerRequest);
  return { worker, ready, waiting };
};

/** Starts the checker if it is not running. False when it cannot run here; the page then carries on without it. */
export const startChecker = async (): Promise<boolean> => {
  if (failed || !canCheckWriting()) return false;
  running ??= launch();
  window.clearTimeout(idleTimer);
  idleTimer = window.setTimeout(stop, IDLE_MS);
  return running.ready;
};

/** Everything happens on this device: the text is never sent anywhere. */
export const checkWriting = async (text: string): Promise<RawIssue[]> => {
  if (!(await startChecker()) || !running) return [];
  const { worker, waiting } = running;
  lastId += 1;
  const id = lastId;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    worker.postMessage({ type: 'check', id, text } satisfies CheckerRequest);
  });
};
