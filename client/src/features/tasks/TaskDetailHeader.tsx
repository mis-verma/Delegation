import { Trash2, Loader2, X, MoreHorizontal, History, Pencil, Check, Repeat } from 'lucide-react';
import { SheetHeader, SheetDescription, SheetTitle, SheetClose } from '@/components/ui/sheet';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { CodeChip } from '../../components/codeChip';
import { DETAIL_HEADER_CLASS, DETAIL_ICON_BUTTON_CLASS, DETAIL_MENU_ITEM_CLASS } from '../../components/detailLayout';
import { taskCode } from './taskDisplay';
import { TaskStatusChip } from './TaskStatusChip';
import type { Task } from '../../api/task';

interface TaskDetailHeaderProps {
  task: Task;
  raisedBy?: string;
  onShowActivity: () => void;
  onEdit?: () => void;
  editing?: boolean;
  onDelete?: () => void;
  isDeleting?: boolean;
  onStopRepeat?: () => void;
}

export const TaskDetailHeader = ({ task, raisedBy, onShowActivity, onEdit, editing = false, onDelete, isDeleting = false, onStopRepeat }: TaskDetailHeaderProps) => (
  <SheetHeader className={DETAIL_HEADER_CLASS}>
    <div className="flex items-center gap-2">
      <div className="flex flex-1 min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
        <CodeChip code={taskCode(task.id)} noun="delegation" />
        <TaskStatusChip status={task.status} declined={!!task.declinedAt} />
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            aria-label={editing ? 'Done editing' : 'Edit title and details'}
            title={editing ? 'Done editing' : 'Edit title and details'}
            className={DETAIL_ICON_BUTTON_CLASS}
          >
            {editing ? <Check size={18} strokeWidth={2.75} className="text-success" /> : <Pencil size={16} strokeWidth={2.25} />}
          </button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" disabled={isDeleting} aria-label="More actions" title="More actions" className={DETAIL_ICON_BUTTON_CLASS}>
              {isDeleting ? <Loader2 size={16} className="animate-spin" /> : <MoreHorizontal size={18} strokeWidth={2.5} />}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52 p-1.5 rounded-xl">
            <DropdownMenuItem onClick={onShowActivity} className={DETAIL_MENU_ITEM_CLASS}>
              <History size={16} className="text-text-muted" />
              Activity and change log
            </DropdownMenuItem>
            {onStopRepeat && (
              <DropdownMenuItem onClick={onStopRepeat} className={DETAIL_MENU_ITEM_CLASS}>
                <Repeat size={16} className="text-text-muted" />
                Stop the repeat
              </DropdownMenuItem>
            )}
            {onDelete && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onDelete} className={`${DETAIL_MENU_ITEM_CLASS} text-danger focus:text-danger`}>
                  <Trash2 size={15} className="text-danger" />
                  Delete delegation
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        <SheetClose className={DETAIL_ICON_BUTTON_CLASS}>
          <X size={18} strokeWidth={2.5} />
          <span className="sr-only">Close</span>
        </SheetClose>
      </div>
    </div>

    <SheetTitle className="sr-only">{task.title}</SheetTitle>
    <SheetDescription className="sr-only">
      {raisedBy ? `Raised by ${raisedBy}` : 'Delegation details'}
    </SheetDescription>
  </SheetHeader>
);
