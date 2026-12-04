export type TatState = 'none' | 'on_track' | 'due_today' | 'late' | 'done_on_time' | 'done_late';

interface TatInput {
  /** Deadline (ticket TAT or delegation due date). Null means no TAT. */
  dueAt: string | null | undefined;
  /** Closing time. Null while the work is still open. */
  doneAt?: string | null;
  /** Work that is finished but has no timestamp yet. */
  done?: boolean;
  now: number;
}

export interface TatResult {
  state: TatState;
  /** Whole days between deadline and finish (done) or now (open). Positive means past the deadline. */
  daysOver: number;
}

const startOfDay = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);

/** One answer for "is this on time?", read from the deadline and the finish time only. */
export const tatState = ({ dueAt, doneAt, done = false, now }: TatInput): TatResult => {
  const due = dueAt ? new Date(dueAt).getTime() : NaN;
  if (Number.isNaN(due)) return { state: 'none', daysOver: 0 };
  const end = doneAt ? new Date(doneAt).getTime() : now;
  const daysOver = Math.round((startOfDay(end) - startOfDay(due)) / 86_400_000);
  if (done || doneAt) {
    return { state: doneAt && end > due ? 'done_late' : 'done_on_time', daysOver };
  }
  if (now > due) return { state: 'late', daysOver };
  return { state: startOfDay(due) === startOfDay(now) ? 'due_today' : 'on_track', daysOver };
};
