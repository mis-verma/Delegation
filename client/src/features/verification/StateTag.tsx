import { ApprovalStatusChip } from '../../components';
import type { ResponseState } from './responseState';

const LOOK: Record<ResponseState | 'pending', { status: string; label: string }> = {
  pending: { status: 'PENDING', label: 'Pending' },
  approved: { status: 'APPROVED', label: 'Approved' },
  submitted: { status: 'SUBMITTED', label: 'Submitted' },
  sent_back: { status: 'SENT_BACK', label: 'Sent back' },
  with_head: { status: 'PENDING', label: 'With head' },
  with_pc: { status: 'PENDING', label: 'With PC' },
};

/** Where a response stands, in the status chip every other page uses. */
export const StateTag = ({ state }: { state: ResponseState | 'pending' }) => <ApprovalStatusChip {...LOOK[state]} />;
