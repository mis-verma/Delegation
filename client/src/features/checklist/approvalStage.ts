import type { ChecklistInstance } from '../../api/checklistInstances';
import type { Role } from '../../api/auth';
import { isHeadRole } from '../../lib/departmentHead';

type StageFields = Pick<ChecklistInstance, 'verificationStatus' | 'approvalStage' | 'hodApprovedAt'>;

/** Where a waiting run stands with the department head. Nothing to say when it only ever needed the PC. */
export const stageNote = (run: StageFields): string | null => {
  if (run.verificationStatus !== 'PENDING_APPROVAL') return null;
  if (run.approvalStage === 'HOD') return 'With head';
  return run.hodApprovedAt ? 'Head approved' : null;
};

export const approveLabelFor = (role: Role | undefined, run: StageFields): string =>
  run.approvalStage === 'HOD' && isHeadRole(role) ? 'Approve, send to PC' : 'Approve';
