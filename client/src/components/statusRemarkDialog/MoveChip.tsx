import { IconChip } from '../iconChip';
import { StatusChip, getStatusChipMeta, type StatusChipStatus } from '../statusChip';

/** A status inside the change-status window. In progress is normal work, so it stays calm blue there instead of red. */
export const MoveChip = ({ status, label }: { status: StatusChipStatus; label: string }) =>
  status === 'in_progress'
    ? <IconChip icon={getStatusChipMeta(status).icon} tone="bg-info" label={label} />
    : <StatusChip status={status} label={label} />;
