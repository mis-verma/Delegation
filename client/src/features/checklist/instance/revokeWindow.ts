import { isFinishedOnMarks } from '../pointsScore';
import type { ChecklistInstance } from '../../../api/checklistInstances';

export const REVOKE_WINDOW_MS = 30 * 60 * 1000;

/** How long the person who sent a run in may still take it back to change answers; 0 when they can't. */
export const takeBackMsLeft = (
  run: Pick<ChecklistInstance, 'verificationStatus' | 'scoringMode' | 'verifiedAt' | 'submittedAt' | 'submittedBy'>,
  userId: string | undefined,
  now: number,
): number =>
  (!!userId && run.submittedBy === userId && (run.verificationStatus === 'PENDING_APPROVAL' || isFinishedOnMarks(run)) ? revokeMsLeft(run.submittedAt, now) : 0);

export const revokeMsLeft = (submittedAt: string | null | undefined, now: number): number => {
  if (!submittedAt) return 0;
  const sent = new Date(submittedAt).getTime();
  if (!Number.isFinite(sent)) return 0;
  return Math.max(0, sent + REVOKE_WINDOW_MS - now);
};
