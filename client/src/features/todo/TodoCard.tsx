import { ENTITY_CARD_CLASS } from '../../components';
import { activateOnKey } from '../../components/dataTable';
import { cn } from '@/lib/utils';
import { TODO_STRIPE, todoStatusOf } from './todoStatus';
import { TodoCheck, TodoMeta, TodoRowActions } from './TodoParts';
import type { TodoActions, TodoBodyProps } from './todoActions';
import type { Todo } from '../../api/todos';

const TodoCard = ({ todo, actions }: { todo: Todo; actions: TodoActions }) => {
  const status = todoStatusOf(todo);

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => actions.onEdit(todo)}
      onKeyDown={activateOnKey(() => actions.onEdit(todo))}
      aria-label={`Edit "${todo.text}"`}
      className={cn(
        ENTITY_CARD_CLASS,
        'relative cursor-pointer justify-start gap-3 overflow-hidden p-4 sm:p-4 outline-none active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/30',
        todo.completed && 'bg-surface/60',
        status === 'overdue' && 'border-vivid-red/50 hover:border-vivid-red',
      )}
    >
      <span aria-hidden="true" className={cn('absolute inset-x-0 top-0 h-1', TODO_STRIPE[status])} />
      <div className="flex items-start gap-2">
        <TodoCheck todo={todo} onToggle={actions.onToggle} className="-m-2.5" />
        <p
          title={todo.text}
          className={cn(
            'min-w-0 flex-1 t-card font-display tracking-tight leading-snug line-clamp-3 break-words',
            todo.completed ? 'font-medium text-text-muted line-through decoration-text-muted/60' : 'font-semibold text-text',
          )}
        >
          {todo.text}
        </p>
        <TodoRowActions todo={todo} actions={actions} className="-my-1 -mr-1.5" />
      </div>

      <TodoMeta todo={todo} status={status} />
    </article>
  );
};

export const TodoCardsBody = ({ todos, actions }: TodoBodyProps) => (
  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
    {todos.map((todo) => <TodoCard key={todo.id} todo={todo} actions={actions} />)}
  </div>
);
