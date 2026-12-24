import { FileEdit } from 'lucide-react';
import { StatusChip } from '../../components/statusChip';
import { STATUS_LABEL, TASK_CHIP_KEY } from './taskDisplay';
import type { Task } from '../../api/task';

export const TaskStatusChip = ({ status, declined = false, className, iconOnlyOnMobile }: { status: Task['status']; declined?: boolean; className?: string; iconOnlyOnMobile?: boolean }) => (
  <StatusChip
    status={declined ? 'declined' : TASK_CHIP_KEY[status]}
    label={declined ? 'Declined' : STATUS_LABEL[status]}
    icon={status === 'draft' && !declined ? FileEdit : undefined}
    className={className}
    iconOnlyOnMobile={iconOnlyOnMobile}
  />
);
