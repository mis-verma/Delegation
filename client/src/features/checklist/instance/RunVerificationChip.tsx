import { memo } from 'react';
import { Camera } from 'lucide-react';
import { ApprovalStatusChip, IconChip } from '../../../components';
import { getInstanceView } from '../checklistDisplay';
import { isFinishedOnMarks } from '../pointsScore';
import { photosOwed } from './fill/fillProgress';
import type { ChecklistInstance } from '../../../api/checklistInstances';

export const RunVerificationChip = memo(function RunVerificationChip({
  instance,
  className,
}: {
  instance: ChecklistInstance;
  className?: string;
}) {
  const { verification, isComplete } = getInstanceView(instance);
  const photos = isComplete ? photosOwed(instance) : 0;
  if (photos > 0) {
    return <IconChip icon={Camera} tone="bg-alert" label={photos === 1 ? '1 photo left' : `${photos} photos left`} title="Every question is answered. Add the photos, then submit" className={className} />;
  }
  const statusKey = isFinishedOnMarks(instance)
    ? 'SUBMITTED'
    : isComplete && (instance.verificationStatus === 'NOT_SUBMITTED' || instance.verificationStatus === 'REJECTED')
      ? 'READY_TO_SUBMIT'
      : instance.verificationStatus;

  return (
    <ApprovalStatusChip
      status={statusKey}
      label={verification.label}
      className={className}
    />
  );
});

RunVerificationChip.displayName = 'RunVerificationChip';
