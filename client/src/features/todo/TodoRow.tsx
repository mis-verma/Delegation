import { Check, Trash2 } from 'lucide-react';
import { LoadIn } from '../../components';
import { SwipeRow } from '../../components/swipeRow/SwipeRow';
import { TodoCard } from './TodoCard';
import type { TodoBodyProps } from './todoActions';

export const TodoListBody = ({ todos, actions }: TodoBodyProps) => (
  <LoadIn className="flex flex-col gap-2">
    {todos.map((todo) => (
      <SwipeRow
        key={todo.id}
        right={{ label: todo.completed ? 'Not done' : 'Done', icon: <Check size={16} aria-hidden />, tone: 'success', onTrigger: () => actions.onComplete(todo) }}
        left={{ label: 'Delete', icon: <Trash2 size={16} aria-hidden />, tone: 'danger', onTrigger: () => actions.onDelete(todo) }}
      >
        <TodoCard row todo={todo} actions={actions} />
      </SwipeRow>
    ))}
  </LoadIn>
);
