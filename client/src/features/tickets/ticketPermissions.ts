import type { Role } from '../../api/auth';
import type { Ticket } from '../../api/ticket';
import { leadsDepartment, type DepartmentLead } from '../../lib/departmentHead';

export const canChangeTicket = (
  user: (DepartmentLead & { id: string; storeId?: string | null }) | null | undefined,
  ticket: Pick<Ticket, 'assigneeId' | 'userId' | 'departmentId' | 'storeId'> & Partial<Pick<Ticket, 'declinedAt' | 'awaitingHeadApproval'>>,
): boolean => {
  if (!user) return false;
  if (ticket.declinedAt) return false;
  if (user.role === 'ADMIN' || user.role === 'PC') return true;
  if (ticket.awaitingHeadApproval) return false;
  if (user.role === 'AGENT' || user.role === 'USER') return ticket.assigneeId === user.id || ticket.userId === user.id;
  const sameStore = !!user.storeId && ticket.storeId === user.storeId;
  if (user.role === 'MANAGER' || user.role === 'SENIOR') return sameStore || leadsDepartment(user, ticket.departmentId);
  return false;
};

export const canWithdrawTicket = (
  user: { id: string; role: Role } | null | undefined,
  ticket: Pick<Ticket, 'userId' | 'status' | 'statusUpdates'>,
): boolean =>
  !!user
  && user.role !== 'ADMIN' && user.role !== 'PC'
  && ticket.userId === user.id
  && ticket.status === 'OPEN'
  && (ticket.statusUpdates?.length ?? 0) === 0;
