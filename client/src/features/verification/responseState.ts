import { isFinishedOnMarks } from '../checklist/pointsScore';
import type { ChecklistInstance } from '../../api/checklistInstances';

/** What became of a response this viewer has nothing left to decide on. */
export type ResponseState = 'approved' | 'submitted' | 'sent_back' | 'with_head' | 'with_pc';

export const responseStateOf = (run: Pick<ChecklistInstance, 'verificationStatus' | 'approvalStage' | 'scoringMode' | 'verifiedAt'>): ResponseState => {
  const { verificationStatus, approvalStage } = run;
  if (isFinishedOnMarks(run)) return 'submitted';
  if (verificationStatus === 'APPROVED') return 'approved';
  if (verificationStatus === 'REJECTED') return 'sent_back';
  return approvalStage === 'HOD' ? 'with_head' : 'with_pc';
};
