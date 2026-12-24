import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { PRIORITY_MAP } from '../tasks/taskDisplay';
import type { TodoPriority } from '../../api/todos';

const PRIORITIES: TodoPriority[] = ['high', 'medium', 'low'];

interface TodoPriorityMenuProps {
  value: TodoPriority;
  onChange: (priority: TodoPriority) => void;
  children: ReactNode;
}

export const TodoPriorityMenu = ({ value, onChange, children }: TodoPriorityMenuProps) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-40">
      {PRIORITIES.map((p) => {
        const meta = PRIORITY_MAP[p];
        const Icon = meta.icon;
        return (
          <DropdownMenuItem key={p} onClick={() => onChange(p)} className="gap-2.5 py-2 cursor-pointer">
            <span className={`flex size-5 items-center justify-center rounded-full text-white ${meta.solid}`} aria-hidden="true">
              <Icon className="size-3" strokeWidth={2.75} />
            </span>
            <span className="flex-1 text-sm font-medium">{meta.label}</span>
            {value === p && <Check size={14} aria-hidden="true" />}
          </DropdownMenuItem>
        );
      })}
    </DropdownMenuContent>
  </DropdownMenu>
);
