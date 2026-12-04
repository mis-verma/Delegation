import { tatState, type TatResult } from '../../lib/tat';
import type { Task } from '../../api/task';

/** Delegation work counts as finished once it is handed in for approval or done. */
export const taskTat = (task: Pick<Task, 'dueDate' | 'status' | 'submittedAt' | 'verifiedAt' | 'updatedAt'>, now: number): TatResult => {
  const finished = task.status === 'done' || task.status === 'pending_approval';
  const doneAt = finished ? task.submittedAt ?? task.verifiedAt ?? task.updatedAt : null;
  return tatState({ dueAt: task.dueDate, doneAt, done: finished, now });
};
