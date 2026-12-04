import { useMemo } from 'react';
import { useNotificationsQuery } from '../notifications/hooks';
import { useTodosQuery } from '../todo/hook';
import { useSharedNow } from '../../lib/useSharedNow';

/** Unread notification types that mean "something new needs you", by dashboard module key. */
const GIVEN_TYPES: Record<string, ReadonlySet<string>> = {
  delegation: new Set(['TASK_ASSIGNED', 'TASK_ASSIGNMENT_APPROVED', 'TASK_AWAITING_HEAD']),
  tickets: new Set(['TICKET_ASSIGNED', 'TICKET_ASSIGNMENT_APPROVED', 'TICKET_TO_DEPARTMENT', 'TICKET_AWAITING_HEAD', 'TICKET_CLAIMABLE', 'TICKET_GIVEN_TO_CLAIM', 'TICKET_REDIRECTED']),
  checklist: new Set(['CHECKLIST_OPENED', 'CHECKLIST_PENDING_VERIFICATION']),
  approvals: new Set(['CHECKLIST_PENDING_VERIFICATION', 'TICKET_AWAITING_HEAD', 'TASK_AWAITING_HEAD', 'LEAVE_REQUESTED']),
};

const DAY_MS = 86_400_000;

/** How many unread "new for you" items one dashboard module has. Reading the notification clears it. A to-do is new for a day. */
export const useNewGiven = (moduleKey: string): number => {
  const { data } = useNotificationsQuery();
  const { data: todos } = useTodosQuery(moduleKey === 'todo');
  const now = useSharedNow();
  return useMemo(() => {
    if (moduleKey === 'todo') {
      const since = now - DAY_MS;
      return (todos ?? []).filter((t) => !t.completed && new Date(t.createdAt).getTime() >= since).length;
    }
    const types = GIVEN_TYPES[moduleKey];
    return types ? (data ?? []).filter((n) => !n.isRead && types.has(n.type)).length : 0;
  }, [data, todos, moduleKey, now]);
};
