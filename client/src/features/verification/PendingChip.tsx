import { ApprovalStatusChip } from '../../components';

/** How many still wait, or that all are decided. */
export const PendingChip = ({ pending }: { pending: number }) =>
  pending > 0 ? <ApprovalStatusChip status="PENDING" label={`${pending} pending`} /> : <ApprovalStatusChip status="APPROVED" label="Done" />;
