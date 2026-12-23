import type { ChecklistInstance } from '../../api/checklistInstances';
import type { Role } from '../../api/auth';

type StageFields = Pick<ChecklistInstance, 'verificationStatus' | 'approvalStage' | 'hodApprovedAt'>;

export const isHeadRole = (role: Role | undefined) => role === 'MANAGER' || role === 'SENIOR';

/** Where a waiting run stands with the department head. Nothing to say when it only ever needed the PC. */
export const stageNote = (run: StageFields): string | null => {
  if (run.verificationStatus !== 'PENDING_APPROVAL') return null;
  if (run.approvalStage === 'HOD') return 'With head';
  return run.hodApprovedAt ? 'Head approved' : null;
};

export const approveLabelFor = (role: Role | undefined, run: StageFields): string =>
  run.approvalStage === 'HOD' && isHeadRole(role) ? 'Approve, send to PC' : 'Approve';
