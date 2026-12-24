import { COMPACT_GRID, LoadIn } from '../../components';
import { activateOnKey } from '../../components/dataTable';
import { WORK_CARD_CLASS } from '../../components/workCard';
import { cn } from '@/lib/utils';
import { todoStatusOf } from './todoStatus';
import { TodoCheck, TodoFacts, TodoMeta, TodoRowActions, TodoTitle } from './TodoParts';
import type { TodoActions, TodoBodyProps } from './todoActions';
import type { Todo } from '../../api/todos';

interface TodoCardProps {
  todo: Todo;
  actions: TodoActions;
  /** One line per to-do where the list has room: the chips sit beside the title. */
  row?: boolean;
}

export const TodoCard = ({ todo, actions, row = false }: TodoCardProps) => (
  <div
    role="button"
    tabIndex={0}
    onClick={() => actions.onEdit(todo)}
    onKeyDown={activateOnKey(() => actions.onEdit(todo))}
    aria-label={`Edit "${todo.text}"`}
    className={cn(WORK_CARD_CLASS, 'group flex-row items-start rounded-xl p-3', row ? '@2xl:items-center' : 'sm:p-4')}
  >
    <TodoCheck todo={todo} onToggle={actions.onToggle} className="-my-2.5 -mx-2" />
    <div className={cn('grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_1fr] items-start gap-x-2 gap-y-2 self-stretch', row && '@2xl:grid-cols-[minmax(0,1fr)_auto_auto] @2xl:grid-rows-1 @2xl:items-center @2xl:gap-x-4')}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <TodoTitle todo={todo} />
        <TodoFacts todo={todo} />
      </div>
      <TodoRowActions todo={todo} actions={actions} className="-my-1" />
      <TodoMeta todo={todo} status={todoStatusOf(todo)} className={cn('col-span-2 self-end', row && '@2xl:order-first @2xl:col-span-1 @2xl:col-start-2 @2xl:row-start-1 @2xl:self-center')} />
    </div>
  </div>
);

export const TodoCardsBody = ({ todos, actions }: TodoBodyProps) => (
  <LoadIn className={COMPACT_GRID}>
    {todos.map((todo) => <TodoCard key={todo.id} todo={todo} actions={actions} />)}
  </LoadIn>
);
