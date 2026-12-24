import { useState, type FormEvent } from 'react';
import { Plus, CornerDownLeft, CalendarClock, Tag as TagIcon } from 'lucide-react';
import { Button, DatePicker, LabelDisc } from '../../components';
import { cn } from '@/lib/utils';
import { PRIORITY_MAP } from '../tasks/taskDisplay';
import { useCreateTodoMutation } from './hook';
import { useTagsQuery } from '../tags/hook';
import { TodoLabelMenu } from './TodoLabelMenu';
import { TodoPriorityMenu } from './TodoMenus';
import { dueLabel } from './todoDate';
import type { TodoPriority } from '../../api/todos';

const MAX_LENGTH = 200;

const CHIP_CLASS = 'inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border border-border/60 bg-surface px-2.5 t-meta font-display font-semibold text-text-secondary outline-none transition-[color,background-color,border-color,scale] duration-150 ease-out cursor-pointer active:scale-[0.97] hover:border-border-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 [&_svg]:shrink-0';

const CHIP_ON_CLASS = 'border-primary-500/40 bg-primary-500/10 text-primary-700 dark:text-primary-300';

export const TodoQuickAdd = () => {
  const [text, setText] = useState('');
  const [dueDate, setDueDate] = useState<Date | null>(null);
  const [priority, setPriority] = useState<TodoPriority>('medium');
  const [tagIds, setTagIds] = useState<string[]>([]);
  const { data: tags = [] } = useTagsQuery();
  const [touched, setTouched] = useState(false);
  const createMut = useCreateTodoMutation();
  const trimmed = text.trim();
  const firstLabel = tags.find((tag) => tag.id === tagIds[0]);
  const PriorityIcon = PRIORITY_MAP[priority].icon;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed || createMut.isPending) return;
    createMut.mutate(
      { text: trimmed, priority, dueDate: dueDate ? dueDate.toISOString() : undefined, tagIds: tagIds.length ? tagIds : undefined },
      { onSuccess: () => { setText(''); setDueDate(null); setPriority('medium'); setTagIds([]); setTouched(false); } },
    );
  };

  return (
    <form
      onSubmit={submit}
      onFocus={() => setTouched(true)}
      className="flex flex-col gap-2 sm:flex-row sm:items-center"
      aria-label="Add a to-do"
    >
      <div className="flex min-w-0 items-center gap-2 sm:flex-1">
      <label
        htmlFor="todo-quick-add"
        className={cn(
          'flex flex-1 min-w-0 items-center gap-3 h-11 px-3.5 rounded-xl border bg-surface cursor-text transition-colors duration-150',
          'border-border/60 hover:border-border-hover focus-within:border-primary-400',
        )}
      >
        <Plus size={18} strokeWidth={2.25} className="shrink-0 text-text-muted" aria-hidden="true" />
        <input
          id="todo-quick-add"
          type="text"
          enterKeyHint="done"
          autoComplete="off"
          maxLength={MAX_LENGTH}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add a to-do"
          className="min-w-0 flex-1 bg-transparent text-base sm:text-sm font-display font-medium text-text placeholder:text-text-muted outline-none"
        />
        {trimmed && (
          <span className="hidden lg:flex items-center gap-1 shrink-0 t-meta font-display font-semibold text-text-muted" aria-hidden="true">
            <CornerDownLeft size={12} />
            Enter
          </span>
        )}
      </label>
        <Button
          type="submit"
          variant="primary"
          size="sm"
          isLoading={createMut.isPending}
          disabled={!trimmed}
          aria-label="Add the to-do"
          className="h-11 shrink-0 rounded-xl px-4 font-display sm:hidden"
        >
          Add
        </Button>
      </div>

      <div className={cn('flex flex-wrap items-center gap-2', !touched && 'max-sm:hidden')}>
        <DatePicker
          due
          align="end"
          value={dueDate}
          onChange={setDueDate}
          trigger={
            <button type="button" className={cn(CHIP_CLASS, dueDate && CHIP_ON_CLASS)} aria-label={dueDate ? `Due ${dueLabel(dueDate)}. Change the due date` : 'Set a due date'}>
              <CalendarClock className="size-4" aria-hidden="true" />
              <span className="tabular-nums">{dueDate ? dueLabel(dueDate) : 'Due date'}</span>
            </button>
          }
        />
        {tags.length > 0 && (
          <TodoLabelMenu
            tags={tags}
            value={tagIds}
            onChange={setTagIds}
            trigger={
              <button type="button" className={cn(CHIP_CLASS, firstLabel && CHIP_ON_CLASS)} aria-label={firstLabel ? `${tagIds.length} ${tagIds.length === 1 ? 'label' : 'labels'}. Change the labels` : 'Add labels'}>
                {firstLabel ? <LabelDisc tag={firstLabel} /> : <TagIcon className="size-4" aria-hidden="true" />}
                <span className="max-w-28 truncate">{firstLabel?.name ?? 'Label'}</span>
                {tagIds.length > 1 && <span className="tabular-nums">+{tagIds.length - 1}</span>}
              </button>
            }
          />
        )}
        <TodoPriorityMenu value={priority} onChange={setPriority}>
          <button type="button" className={CHIP_CLASS} aria-label={`Priority ${PRIORITY_MAP[priority].label}. Change the priority`}>
            <span className={cn('flex size-4 items-center justify-center rounded-full text-white', PRIORITY_MAP[priority].solid)} aria-hidden="true">
              <PriorityIcon className="size-2.5" strokeWidth={2.75} />
            </span>
            {PRIORITY_MAP[priority].label}
          </button>
        </TodoPriorityMenu>
        <Button
          type="submit"
          variant="primary"
          size="sm"
          isLoading={createMut.isPending}
          disabled={!trimmed}
          className="ml-auto h-11 shrink-0 rounded-xl px-4 font-display max-sm:hidden sm:ml-0"
        >
          Add
        </Button>
      </div>
    </form>
  );
};
