import type { DropdownAction } from '@/components/dropdown';
import { getStatusChipMeta } from '../../components/statusChip';
import type { Task } from '../../api/task';
import { MOVABLE_STATUSES, STATUS_LABEL, TASK_CHIP_KEY } from './taskDisplay';
import { isMoveBlocked } from './taskStatusModel';

/** The statuses a delegation can move to, as menu rows. The ones it cannot reach from here show greyed out. */
export const taskMoves = (task: Task, frontLine: boolean, onMove: (task: Task, status: Task['status']) => void): DropdownAction[] =>
  MOVABLE_STATUSES.map((status, i) => {
    const { icon, tone } = getStatusChipMeta(TASK_CHIP_KEY[status]);
    return {
      label: STATUS_LABEL[status], icon, tone,
      heading: i === 0 ? 'Move to' : undefined,
      disabled: isMoveBlocked(task.status, status, frontLine),
      onClick: () => onMove(task, status),
    };
  });
