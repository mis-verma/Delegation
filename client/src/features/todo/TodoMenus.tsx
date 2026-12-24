import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { PickerShell } from '../../components/dateTime/PickerShell';
import { OptionList, type ListOption } from '../../components/dropdown';
import { PRIORITY_MAP } from '../tasks/taskDisplay';
import type { TodoPriority } from '../../api/todos';

const OPTIONS: ListOption[] = (['high', 'medium', 'low'] as const).map((value) => {
  const { icon: Icon, solid, label } = PRIORITY_MAP[value];
  return {
    value, label,
    lead: <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full text-white', solid)} aria-hidden="true"><Icon className="size-3.5" /></span>,
  };
});

interface TodoPriorityMenuProps {
  value: TodoPriority;
  onChange: (priority: TodoPriority) => void;
  children: ReactNode;
}

export const TodoPriorityMenu = ({ value, onChange, children }: TodoPriorityMenuProps) => {
  const [open, setOpen] = useState(false);
  return (
    <PickerShell bare list align="end" open={open} onOpenChange={setOpen} trigger={children} title="Priority" popoverClassName="w-44 min-w-44">
      <OptionList label="Priority" options={OPTIONS} selected={[value]} onToggle={(v) => { setOpen(false); onChange(v as TodoPriority); }} />
    </PickerShell>
  );
};
