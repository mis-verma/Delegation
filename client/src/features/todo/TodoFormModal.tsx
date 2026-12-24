import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { haptic } from '../../lib/haptics';
import { clearKept, readKept, writeKept } from '../../lib/keptForm';
import { useAuth } from '../../context/AuthContext';
import { ListTodo, Check, CalendarDays, Lock, Flag, Trash2, CircleCheck } from 'lucide-react';
import { Button, Modal, DateRangePicker, type DateRangeValue } from '../../components';
import { FormField } from '../tickets/form/FormField';
import { QuickDueOptions } from '../tickets/form/QuickDueOptions';
import { cn } from '@/lib/utils';
import { TaskPriorityChipPicker } from '../tasks/TaskPriorityChipPicker';
import { LabelsField } from '../tags/LabelsField';
import { useTagsQuery } from '../tags/hook';
import { useCreateTodoMutation, useUpdateTodoMutation, useDeleteTodoMutation } from './hook';
import type { Todo, TodoPriority } from '../../api/todos';

interface TodoFormModalProps {
  todo?: Todo;
  defaultDueDate?: Date;
  onClose: () => void;
}

const MAX_LENGTH = 200;
const COUNT_FROM = 150;

interface KeptTodo {
  text?: string;
  priority?: TodoPriority;
  dueDate?: string | null;
  tagIds?: string[];
}

export const TodoFormModal = ({ todo, defaultDueDate, onClose }: TodoFormModalProps) => {
  const isEdit = !!todo;
  const { user } = useAuth();
  const keptKey = `todo:${user?.id ?? 'anon'}`;
  const [kept] = useState(() => (todo ? null : readKept<KeptTodo>(keptKey)));
  const [text, setText] = useState(todo?.text ?? kept?.text ?? '');
  const [dueDate, setDueDate] = useState<Date | null>(todo?.dueDate ? new Date(todo.dueDate) : defaultDueDate ?? (kept?.dueDate ? new Date(kept.dueDate) : null));
  const [priority, setPriority] = useState<TodoPriority>(todo?.priority ?? kept?.priority ?? 'medium');
  const [completed, setCompleted] = useState(todo?.completed ?? false);
  const [tagIds, setTagIds] = useState<string[]>(todo?.tags?.map((tag) => tag.id) ?? kept?.tagIds ?? []);
  const { data: tags = [] } = useTagsQuery();
  const [error, setError] = useState<string | null>(null);

  const createMut = useCreateTodoMutation();
  const updateMut = useUpdateTodoMutation();
  const deleteMut = useDeleteTodoMutation();
  const isBusy = createMut.isPending || updateMut.isPending;

  const finish = () => {
    clearKept(keptKey);
    onClose();
  };

  useEffect(() => {
    if (isEdit) return undefined;
    const timer = setTimeout(() => {
      if (text.trim()) writeKept(keptKey, { text, priority, dueDate: dueDate ? dueDate.toISOString() : null, tagIds });
      else clearKept(keptKey);
    }, 400);
    return () => clearTimeout(timer);
  }, [isEdit, keptKey, text, priority, dueDate, tagIds]);

  useEffect(() => {
    if (!kept?.text) return;
    toast.info('Brought back what you were typing.', {
      action: {
        label: 'Start over',
        onClick: () => {
          clearKept(keptKey);
          setText('');
          setDueDate(null);
          setPriority('medium');
          setTagIds([]);
        },
      },
    });
  }, [kept, keptKey]);

  const dueIso = dueDate?.toISOString() ?? null;
  const savedDue = todo?.dueDate ? new Date(todo.dueDate).toISOString() : null;
  const labelsChanged = tagIds.length !== (todo?.tags?.length ?? 0) || !!todo?.tags?.some((tag) => !tagIds.includes(tag.id));
  const isDirty = todo
    ? text.trim() !== todo.text || priority !== todo.priority || completed !== todo.completed || dueIso !== savedDue || labelsChanged
    : text.trim().length > 0 || (dueDate?.getTime() ?? null) !== (defaultDueDate?.getTime() ?? null);

  const handleDelete = () => {
    if (!todo) return;
    deleteMut.mutate(todo.id);
    finish();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) {
      setError('Write what needs doing first.');
      haptic('error');
      return;
    }
    if (todo) {
      updateMut.mutate(
        { id: todo.id, payload: { text: trimmed, priority, completed, dueDate: dueIso, ...(labelsChanged ? { tagIds } : {}) } },
        { onSuccess: finish },
      );
    } else {
      createMut.mutate(
        { text: trimmed, priority, dueDate: dueIso ?? undefined, tagIds },
        { onSuccess: () => { haptic('success'); finish(); } },
      );
    }
  };

  const dueOverdue = !!dueDate && dueDate < new Date() && !completed;

  return (
    <Modal hideDescriptionOnPhone
      open
      onClose={finish}
      size="md"
      icon={<ListTodo className="w-5 h-5" />}
      title={isEdit ? 'Edit to-do' : 'New to-do'}
      description="Only you see your to-dos."
      bodyClassName="p-0 sm:p-0 overflow-y-auto"
      headerClassName="border-b-0"
      footerClassName="border-t-0"
      closeButtonClassName="sm:hidden"
      dirty={isDirty && !isBusy}
      footer={
        <div className="flex items-center justify-end gap-2 sm:gap-3 w-full">
          {todo && (
            <Button type="button" variant="ghost" size="sm" onClick={handleDelete} disabled={isBusy} className="mr-auto font-display text-danger hover:bg-danger/10 max-sm:h-11">
              <Trash2 size={15} aria-hidden="true" />
              Delete
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={finish} disabled={isBusy} className="hidden sm:inline-flex font-display">
            Cancel
          </Button>
          <Button type="submit" form="todo-form" variant="primary" size="sm" isLoading={isBusy} className="max-sm:flex-1 max-sm:h-11 font-display">
            {!isBusy && <Check size={16} strokeWidth={2.5} />}
            {isEdit ? 'Save' : 'Add to-do'}
          </Button>
        </div>
      }
    >
      <form id="todo-form" onSubmit={handleSubmit} className="flex flex-col gap-5 px-5 pb-4 pt-0" noValidate>
        <FormField label="To-do" htmlFor="todo-text" icon={<ListTodo className="text-text-light" />} required error={error ?? undefined}>
          <textarea
            id="todo-text"
            autoFocus
            rows={2}
            placeholder="e.g. Call the vendor about the display case"
            value={text}
            onChange={(e) => { setText(e.target.value); if (error) setError(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
            maxLength={MAX_LENGTH}
            aria-invalid={!!error}
            className="field-box max-h-48 resize-none [field-sizing:content]"
          />
          {text.length > COUNT_FROM && <span className="self-end t-meta tabular-nums text-text-muted">{text.length}/{MAX_LENGTH}</span>}
        </FormField>

        {isEdit && (
          <button
            type="button"
            role="checkbox"
            aria-checked={completed}
            onClick={() => setCompleted((v) => !v)}
            disabled={isBusy}
            className={cn(
              'flex items-center gap-2.5 min-h-11 px-4 rounded-xl border t-meta font-display font-semibold text-left transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985]',
              completed ? 'border-success/40 bg-success/10 text-success' : 'border-transparent bg-surface-hover/50 text-text-secondary hover:bg-surface-hover',
            )}
          >
            <CircleCheck size={16} aria-hidden="true" />
            {completed ? 'Marked as done' : 'Mark as done'}
          </button>
        )}

        <FormField
          label="Due"
          icon={<CalendarDays className="text-text-light" />}
          optional
          hint="Pick a quick day or choose a date, or leave it open."
          error={dueOverdue ? 'This time has already passed.' : undefined}
        >
          <QuickDueOptions value={dueDate} onPick={setDueDate} />
          <DateRangePicker
            tiles
            showTime
            hidePresets
            dueOnly
            value={{ from: null, to: dueDate }}
            onChange={(range: DateRangeValue) => setDueDate(range.to)}
            minDate={new Date()}
            invalid={dueOverdue}
            placeholder="Pick a day and time"
          />
        </FormField>

        <FormField label="Priority" icon={<Flag className="text-text-light" />}>
          <TaskPriorityChipPicker value={priority} onChange={setPriority} fullWidth />
        </FormField>

        <LabelsField tags={tags} selectedIds={tagIds} onChange={setTagIds} canCreate={user?.role === 'ADMIN' || user?.role === 'PC'} />

        <p className="flex items-center gap-1.5 t-meta text-text-muted sm:hidden">
          <Lock size={12} aria-hidden="true" />
          Only you see your to-dos.
        </p>
      </form>
    </Modal>
  );
};
