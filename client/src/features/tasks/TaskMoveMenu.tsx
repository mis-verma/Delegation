import { MoveRight } from 'lucide-react';
import { Dropdown } from '@/components/dropdown';
import { useAuth } from '../../context/AuthContext';
import { OWN_SCOPE_ROLES } from '../../api/auth';
import { taskMoves } from './taskMoves';
import { canMoveTask } from './taskPermissions';
import type { Task } from '../../api/task';

interface TaskMoveMenuProps {
  task: Task;
  onMove: (task: Task, status: Task['status']) => void;
}

export const TaskMoveMenu = ({ task, onMove }: TaskMoveMenuProps) => {
  const { user } = useAuth();
  if (!canMoveTask(task, user)) return null;
  const frontLine = !!user && OWN_SCOPE_ROLES.includes(user.role);

  return (
    // The menu's own clicks must not open the row it sits in.
    <span className="inline-flex" onClick={(e) => e.stopPropagation()}>
      <Dropdown
        title="Move delegation"
        items={taskMoves(task, frontLine, onMove)}
        trigger={(
          <button
            type="button"
            aria-label={`Move ${task.title} to another status`}
            title="Move to another status"
            className="flex items-center justify-center size-8 pointer-coarse:size-11 rounded-md text-text-light hover:text-primary-600 hover:bg-primary-500/10 focus-visible:ring-2 focus-visible:ring-primary-500/40 transition-colors duration-200 ease-out cursor-pointer outline-none"
          >
            <MoveRight size={16} strokeWidth={2.5} />
          </button>
        )}
      />
    </span>
  );
};
