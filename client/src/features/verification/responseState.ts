import type { ChecklistInstance } from '../../api/checklistInstances';

/** What became of a response this viewer has nothing left to decide on. */
export type ResponseState = 'approved' | 'sent_back' | 'with_head' | 'with_pc';

interface StateLook {
  label: string;
  text: string;
  tag: string;
}

const WAITING = { text: 'text-gold-deep dark:text-gold', tag: 'bg-gold/20 text-gold-deep dark:text-gold' };

export const STATE_LOOK: Record<ResponseState, StateLook> = {
  approved: { label: 'Approved', text: 'text-success', tag: 'bg-success/12 text-success' },
  sent_back: { label: 'Sent back', text: 'text-danger', tag: 'bg-danger/12 text-danger' },
  with_head: { label: 'With head', ...WAITING },
  with_pc: { label: 'With PC', ...WAITING },
};

export const responseStateOf = ({ verificationStatus, approvalStage }: Pick<ChecklistInstance, 'verificationStatus' | 'approvalStage'>): ResponseState => {
  if (verificationStatus === 'APPROVED') return 'approved';
  if (verificationStatus === 'REJECTED') return 'sent_back';
  return approvalStage === 'HOD' ? 'with_head' : 'with_pc';
};
