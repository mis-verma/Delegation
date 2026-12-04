import { useMemo } from 'react';
import { useNotificationsQuery } from '../notifications/hooks';

/** Unread notification types that mean "something new was given to you", by dashboard module key. */
const GIVEN_TYPES: Record<string, ReadonlySet<string>> = {
  delegation: new Set(['TASK_ASSIGNED', 'TASK_ASSIGNMENT_APPROVED', 'TASK_AWAITING_HEAD']),
  tickets: new Set(['TICKET_ASSIGNED', 'TICKET_ASSIGNMENT_APPROVED', 'TICKET_TO_DEPARTMENT', 'TICKET_AWAITING_HEAD', 'TICKET_CLAIMABLE', 'TICKET_GIVEN_TO_CLAIM', 'TICKET_REDIRECTED']),
  checklist: new Set(['CHECKLIST_OPENED', 'CHECKLIST_PENDING_VERIFICATION']),
};

/** How many unread "new for you" items each dashboard module has. Reading the notification clears it. */
export const useNewGivenCounts = (): Record<string, number> => {
  const { data } = useNotificationsQuery();
  return useMemo(() => {
    const counts: Record<string, number> = {};
    for (const n of data ?? []) {
      if (n.isRead) continue;
      for (const [module, types] of Object.entries(GIVEN_TYPES)) if (types.has(n.type)) counts[module] = (counts[module] ?? 0) + 1;
    }
    return counts;
  }, [data]);
};
