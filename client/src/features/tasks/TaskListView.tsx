import { memo } from 'react';
import { TagChip } from '../../components';
import {
  TatText, WORK_CARD_CLASS, WORK_CARD_TITLE_CLASS, WORK_CODE_CLASS, WORK_GRID_CLASS, WORK_META_CLASS, WORK_NUMBER_CLASS, WorkPill, workNumber, type WorkPillTone,
} from '../../components/workCard';
import { useSharedNow } from '../../lib/useSharedNow';
import { taskTat } from './taskTat';
import { taskCode } from './taskDisplay';
import { formatShortDate, taskAssigneeIds, type CardFieldVisibility } from './cardFields';
import { getTaskChecklistProgress } from '../../lib/checklistProgress';
import type { Task } from '../../api/task';

interface TaskListViewProps {
  tasks: Task[];
  departmentNames?: Map<string, string>;
  assigneeNames?: Map<string, string>;
  onOpen: (task: Task, mode?: 'view' | 'edit') => void;
  fields: CardFieldVisibility;
  newlyAssignedTaskIds?: Set<string>;
}

type PillKey = Task['status'] | 'declined';

const STATUS_PILL: Record<PillKey, { label: string; tone: WorkPillTone }> = {
  draft: { label: 'Draft', tone: 'muted' },
  todo: { label: 'To do', tone: 'neutral' },
  in_progress: { label: 'In progress', tone: 'active' },
  pending_approval: { label: 'In review', tone: 'review' },
  done: { label: 'Done', tone: 'success' },
  on_hold: { label: 'On hold', tone: 'warning' },
  declined: { label: 'Declined', tone: 'danger' },
};

const PRIORITY_PILL: Record<Task['priority'], { label: string; tone: WorkPillTone }> = {
  high: { label: 'High', tone: 'priorityHigh' },
  medium: { label: 'Medium', tone: 'priorityMedium' },
  low: { label: 'Low', tone: 'neutral' },
};

/** Once the work is finished its priority is history, so it stops shouting. */
const priorityPill = (task: Task) => {
  const look = PRIORITY_PILL[task.priority];
  return task.status === 'done' || task.status === 'pending_approval' ? { ...look, tone: 'muted' as const } : look;
};

const TaskTat = ({ task }: { task: Task }) => <TatText state={taskTat(task, useSharedNow()).state} />;

const TaskListViewComponent = ({
  tasks,
  departmentNames,
  assigneeNames,
  onOpen,
  fields,
  newlyAssignedTaskIds,
}: TaskListViewProps) => (
  <ul className={WORK_GRID_CLASS}>
    {tasks.map((task, index) => {
      const checklist = getTaskChecklistProgress(task);
      const department = task.departmentId ? departmentNames?.get(task.departmentId) : undefined;
      const owners = taskAssigneeIds(task).map((id) => assigneeNames?.get(id)).filter((n): n is string => !!n);
      const pill = STATUS_PILL[task.declinedAt ? 'declined' : task.status];
      const priority = priorityPill(task);
      const meta = [
        fields.assignee && (owners.length ? owners.join(', ') : 'Unassigned'),
        fields.department && department,
        fields.dueDate && task.dueDate && `Due ${formatShortDate(task.dueDate)}`,
        checklist.progress !== null && fields.subtasks && `${checklist.progress}% checked`,
      ].filter(Boolean).join(' • ');

      return (
        <li key={task.id}>
          <div
            role="button"
            tabIndex={0}
            onClick={() => onOpen(task)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              onOpen(task);
            }}
            className={WORK_CARD_CLASS}
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className={WORK_NUMBER_CLASS}>{workNumber(index)}</span>
              <span className={WORK_CODE_CLASS}>{taskCode(task.id)}</span>
              {newlyAssignedTaskIds?.has(task.id) && (
                <span className="inline-flex h-5 shrink-0 items-center rounded-md bg-success px-1.5 t-meta font-display font-bold uppercase leading-none tracking-wide text-white">New</span>
              )}
              {fields.status && <WorkPill {...pill} className="ml-auto" />}
            </div>

            <span className={WORK_CARD_TITLE_CLASS}>{task.title}</span>

            {meta && <span className={WORK_META_CLASS}>{meta}</span>}

            <div className="flex min-w-0 flex-wrap items-center gap-2 pt-1">
              {fields.priority && <WorkPill {...priority} />}
              {task.tags?.slice(0, 2).map((tag) => <TagChip key={tag.id} tag={tag} />)}
              {fields.dueDate && <TaskTat task={task} />}
            </div>
          </div>
        </li>
      );
    })}
  </ul>
);

export const TaskListView = memo(TaskListViewComponent);
