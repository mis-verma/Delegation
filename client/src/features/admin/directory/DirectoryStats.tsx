import { useMemo } from 'react';
import { Building2, Radio, Store, UserRoundX, Users } from 'lucide-react';
import { StatTiles, type StatTileItem } from '../../../components';
import { useDepartmentsQuery, usePresenceQuery, useUsersQuery } from '../hook';
import { useStoresQuery } from '../../tickets/hook';
import { useLeaveQuery } from '../../leave/hook';
import { useOrgToday } from '../../checklist/useOrgToday';
import { buildOrgSnapshot, type OrgSnapshot } from './orgSnapshot';

const href = (tab: string, filters: Record<string, string> = {}): string => `?${new URLSearchParams({ tab, ...filters }).toString()}`;

const listed = (parts: readonly [count: number | null, what: string][], none: string): string =>
  parts.flatMap(([count, what]) => (count ? [`${count} ${what}`] : [])).join(', ') || none;

const tilesFor = ({ counts, online, onLeave }: OrgSnapshot): StatTileItem[] => [
  {
    key: 'people', label: 'People', icon: Users, tone: 'primary', to: href('users', { status: 'active' }),
    value: counts.activePeople, note: listed([[onLeave, 'on leave']], 'No one on leave'),
  },
  {
    key: 'online', label: 'Online now', short: 'Online', icon: Radio, tone: 'success', to: href('online'),
    value: online, note: `of ${counts.activePeople} people`,
  },
  {
    key: 'departments', label: 'Departments', short: 'Depts', icon: Building2, tone: 'sky', to: href('departments', { status: 'active' }),
    value: counts.activeDepartments, note: counts.activeStores === 1 ? 'in 1 store' : `across ${counts.activeStores} stores`,
  },
  {
    key: 'stores', label: 'Stores', icon: Store, tone: 'gold', to: href('stores', { status: 'active' }),
    value: counts.activeStores, note: counts.inactiveStores > 0 ? `${counts.inactiveStores} closed` : 'all open',
  },
  {
    // Nothing to place goes quiet instead of shouting red at zero.
    key: 'toPlace', label: 'Needs placing', short: 'To place', icon: UserRoundX, to: href('users', { status: 'active' }),
    tone: counts.unplaced > 0 ? 'danger' : 'quiet', alert: counts.unplaced > 0,
    value: counts.unplaced, note: listed([[counts.noStore, 'no store'], [counts.noDepartment, 'no dept']], 'Everyone is placed'),
  },
];

export const DirectoryStats = ({ className }: { className?: string }) => {
  const users = useUsersQuery();
  const departments = useDepartmentsQuery();
  const stores = useStoresQuery();
  const presence = usePresenceQuery();
  const leave = useLeaveQuery();
  const today = useOrgToday();

  const items = useMemo(
    () => tilesFor(buildOrgSnapshot(users.data, departments.data, stores.data, presence.data, leave.data, today)),
    [users.data, departments.data, stores.data, presence.data, leave.data, today],
  );

  return <StatTiles className={className} items={items} label="Overview" isLoading={users.isPending || departments.isPending || stores.isPending} />;
};
