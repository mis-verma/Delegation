import type { ChecklistInstance } from '../../api/checklistInstances';

/** What became of a response this viewer has nothing left to decide on. */
export type ResponseState = 'approved' | 'sent_back' | 'with_head' | 'with_pc';

export const responseStateOf = ({ verificationStatus, approvalStage }: Pick<ChecklistInstance, 'verificationStatus' | 'approvalStage'>): ResponseState => {
  if (verificationStatus === 'APPROVED') return 'approved';
  if (verificationStatus === 'REJECTED') return 'sent_back';
  return approvalStage === 'HOD' ? 'with_head' : 'with_pc';
};
