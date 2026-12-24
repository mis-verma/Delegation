import type { ChecklistInstance } from '../../../api/checklistInstances';

type Viewer = { id: string; role: string } | null | undefined;

export const isDepartmentHead = (user: Viewer): boolean => user?.role === 'MANAGER' || user?.role === 'SENIOR';

/** A head who answered or submitted a critical run for their team can't review it as well. The server refuses it too. */
export const filledAsHead = (user: Viewer, run: Pick<ChecklistInstance, 'isCritical' | 'submittedBy' | 'items'>): boolean =>
  !!user && isDepartmentHead(user) && !!run.isCritical && (
    run.submittedBy === user.id
    || run.items.some((item) => item.completedBy === user.id && item.waivedBy !== user.id)
  );
