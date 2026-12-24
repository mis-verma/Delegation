import type { AdminUser, UserPresence } from '../../../api/admin';
import type { LeaveEntry } from '../../../api/leave';
import { countOrg, type OrgCounts } from './orgCounts';

export interface NamedRow {
  id: string;
  name: string;
  isActive: boolean;
}

export interface OrgSnapshot {
  counts: OrgCounts;
  onLeave: number | null;
  online: number | null;
}

const dayOf = (iso: string): string => iso.slice(0, 10);

export const buildOrgSnapshot = (
  users: AdminUser[] | undefined,
  departments: NamedRow[] | undefined,
  stores: NamedRow[] | undefined,
  presence: UserPresence[] | undefined,
  leave: LeaveEntry[] | undefined,
  today: string,
): OrgSnapshot => {
  const active = (users ?? []).filter((u) => u.isActive);
  const activeIds = new Set(active.map((u) => u.id));
  const onlineIds = new Set((presence ?? []).filter((p) => p.online && activeIds.has(p.id)).map((p) => p.id));

  const leaveIds = new Set(
    (leave ?? [])
      .filter((l) => l.status === 'APPROVED' && dayOf(l.startDate) <= today && today <= dayOf(l.endDate) && activeIds.has(l.userId))
      .map((l) => l.userId),
  );

  return {
    counts: countOrg(users, departments, stores),
    onLeave: leave ? leaveIds.size : null,
    online: users && presence ? onlineIds.size : null,
  };
};
